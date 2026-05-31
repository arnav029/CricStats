"""
model.py — Stage A lookup-table baseline + Stage B HistGradientBoostingClassifier.

Outputs per-ball xRuns and xWicket columns, saves model artefacts.
"""

import json
import pickle
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import log_loss
from sklearn.preprocessing import LabelEncoder

ROOT = Path(__file__).parent.parent
OUT = ROOT / "out"

FEATURE_COLS = [
    "phase",
    "over",
    "ball_in_over",
    "balls_bowled",
    "wickets_lost",
    "innings_num",
    "batting_position",
    "current_run_rate",
    "partnership_runs",
    "partnership_balls",
    "runs_required",
    "balls_remaining",
    "required_run_rate",
    "wickets_in_hand",
    "balls_since_boundary",
    "dot_ball_streak",
    "venue_enc",  # target-encoded venue
]

# Ordered outcome labels: 0,1,2,3,4,6,W → 0-6
LABEL_ORDER = [0, 1, 2, 3, 4, 5, 6]
LABEL_TO_RUNS = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 0}


# ── Stage A: lookup table ──────────────────────────────────────────────────────

def build_lookup(train_df: pd.DataFrame) -> dict:
    """
    Group by (innings_num, phase, wickets_bin) and compute mean outcome distribution.
    Returns a dict keyed by tuple → {label: probability, 'xRuns': float, 'xWicket': float}
    """
    df = train_df.copy()
    df["wickets_bin"] = df["wickets_lost"].clip(0, 6)

    # Build one-hot of outcome labels then mean
    for lbl in range(7):
        df[f"is_{lbl}"] = (df["outcome_label"] == lbl).astype(float)

    grp = df.groupby(["innings_num", "phase", "wickets_bin"])[[f"is_{l}" for l in range(7)]].mean()

    lookup = {}
    for key, row in grp.iterrows():
        probs = row.values  # length 7
        xruns = sum(LABEL_TO_RUNS[l] * probs[l] for l in range(7))
        lookup[key] = {
            "probs": probs.tolist(),
            "xRuns": float(xruns),
            "xWicket": float(probs[6]),
        }
    return lookup


def apply_lookup(df: pd.DataFrame, lookup: dict) -> pd.DataFrame:
    df = df.copy()
    df["wickets_bin"] = df["wickets_lost"].clip(0, 6)
    # fallback for unseen keys
    fallback_probs = [1 / 7] * 7

    def _get(row):
        key = (row["innings_num"], row["phase"], row["wickets_bin"])
        entry = lookup.get(key)
        if entry is None:
            # try relaxing wickets
            for wb in range(int(row["wickets_bin"]), -1, -1):
                entry = lookup.get((row["innings_num"], row["phase"], wb))
                if entry:
                    break
        if entry is None:
            probs = fallback_probs
            xr, xw = sum(LABEL_TO_RUNS[l] * p for l, p in enumerate(probs)), 1 / 7
        else:
            probs, xr, xw = entry["probs"], entry["xRuns"], entry["xWicket"]
        return pd.Series({"xRuns_lookup": xr, "xWicket_lookup": xw})

    vals = df.apply(_get, axis=1)
    df["xRuns_lookup"] = vals["xRuns_lookup"]
    df["xWicket_lookup"] = vals["xWicket_lookup"]
    return df


# ── Venue target encoding ──────────────────────────────────────────────────────

def target_encode_venue(train_df: pd.DataFrame, test_df: pd.DataFrame) -> tuple:
    venue_mean = train_df.groupby("venue")["runs_batter"].mean()
    global_mean = train_df["runs_batter"].mean()
    train_df = train_df.copy()
    test_df = test_df.copy()
    train_df["venue_enc"] = train_df["venue"].map(venue_mean).fillna(global_mean)
    test_df["venue_enc"] = test_df["venue"].map(venue_mean).fillna(global_mean)
    return train_df, test_df, venue_mean, global_mean


# ── Stage B: HistGBM ───────────────────────────────────────────────────────────

def train_model(train_df: pd.DataFrame) -> HistGradientBoostingClassifier:
    X = train_df[FEATURE_COLS].values
    y = train_df["outcome_label"].values
    model = HistGradientBoostingClassifier(
        max_iter=400,
        learning_rate=0.05,
        max_depth=5,
        min_samples_leaf=100,
        random_state=42,
        early_stopping=True,
        validation_fraction=0.05,
        n_iter_no_change=20,
    )
    model.fit(X, y)
    return model


def predict_xruns(model, df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    X = df[FEATURE_COLS].values
    proba = model.predict_proba(X)  # shape (N, 7)
    classes = model.classes_  # may not be 0-6 if some labels missing in train
    # build aligned prob matrix
    full_proba = np.zeros((len(df), 7))
    for i, c in enumerate(classes):
        full_proba[:, c] = proba[:, i]
    run_values = np.array([LABEL_TO_RUNS[l] for l in range(7)])
    df["xRuns"] = full_proba @ run_values
    df["xWicket"] = full_proba[:, 6]
    return df


# ── Main ───────────────────────────────────────────────────────────────────────

def run(data_path: Path | None = None):
    OUT.mkdir(exist_ok=True)

    if data_path is None:
        feat_path = OUT / "features_batter.parquet"
    else:
        feat_path = data_path

    print(f"Loading features from {feat_path}...")
    df = pd.read_parquet(feat_path)
    print(f"  {len(df):,} batter-faced balls")

    # Season-based split
    train_df = df[df["season"] <= 2022].copy()
    val_df = df[df["season"] == 2023].copy()
    test_df = df[df["season"] >= 2024].copy()
    print(f"  Train: {len(train_df):,}  Val: {len(val_df):,}  Test: {len(test_df):,}")

    # --- Stage A: lookup table ---
    print("\nStage A: Building lookup table...")
    lookup = build_lookup(train_df)
    with open(OUT / "lookup_table.json", "w") as f:
        # keys are tuples → convert to strings
        json.dump({str(k): v for k, v in lookup.items()}, f)
    print(f"  {len(lookup)} lookup bins saved")

    for name, split_df in [("train", train_df), ("val", val_df), ("test", test_df)]:
        if len(split_df) == 0:
            continue
        split_df = apply_lookup(split_df, lookup)
        # build pseudo-proba from lookup for log-loss
        def _pseudo_proba(row):
            key = (row["innings_num"], row["phase"], min(row["wickets_lost"], 6))
            entry = lookup.get(key, {"probs": [1/7]*7})
            return entry["probs"]
        proba = np.array(split_df.apply(_pseudo_proba, axis=1).tolist())
        ll = log_loss(split_df["outcome_label"], proba, labels=list(range(7)))
        print(f"  Lookup log-loss [{name}]: {ll:.4f}")

    # --- Stage B: GBM ---
    print("\nStage B: Target-encoding venues...")
    train_enc, val_enc, venue_mean, global_mean = target_encode_venue(train_df, val_df)
    _, test_enc, _, _ = target_encode_venue(train_df, test_df)
    # save venue encoding
    venue_enc_data = {"venue_mean": venue_mean.to_dict(), "global_mean": float(global_mean)}
    with open(OUT / "venue_enc.json", "w") as f:
        json.dump(venue_enc_data, f)

    print("Training HistGradientBoostingClassifier...")
    model = train_model(train_enc)

    results = {}
    for name, split_df in [("train", train_enc), ("val", val_enc), ("test", test_enc)]:
        if len(split_df) == 0:
            continue
        X = split_df[FEATURE_COLS].values
        y = split_df["outcome_label"].values
        proba = model.predict_proba(X)
        classes = model.classes_
        full_proba = np.zeros((len(split_df), 7))
        for i, c in enumerate(classes):
            full_proba[:, c] = proba[:, i]
        ll = log_loss(y, full_proba, labels=list(range(7)))
        print(f"  GBM log-loss [{name}]: {ll:.4f}")
        results[name] = ll

    # Save model
    with open(OUT / "model.pkl", "wb") as f:
        pickle.dump({"model": model, "venue_mean": venue_mean, "global_mean": global_mean}, f)
    print(f"  Model saved -> {OUT / 'model.pkl'}")

    # --- Add xRuns/xWicket to full dataset ---
    print("\nAdding xRuns/xWicket to full dataset...")
    # Apply venue encoding to all splits
    df2 = df.copy()
    df2["venue_enc"] = df2["venue"].map(venue_mean).fillna(global_mean)
    df2 = apply_lookup(df2, lookup)
    df2 = predict_xruns(model, df2)
    df2.to_parquet(OUT / "features_with_xruns.parquet", index=False)
    print(f"  Saved -> {OUT / 'features_with_xruns.parquet'}")
    return df2


if __name__ == "__main__":
    run()
