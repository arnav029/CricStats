"""
aggregate.py — Compute player-level RAE, shrinkage, and export players.json.
"""

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd


class _NaNSafeEncoder(json.JSONEncoder):
    def iterencode(self, o, _one_shot=False):
        return super().iterencode(self._clean(o), _one_shot)

    def _clean(self, o):
        if isinstance(o, float) and math.isnan(o):
            return None
        if isinstance(o, dict):
            return {k: self._clean(v) for k, v in o.items()}
        if isinstance(o, list):
            return [self._clean(v) for v in o]
        return o

ROOT = Path(__file__).parent.parent
OUT = ROOT / "out"

SHRINKAGE_K = 200
MIN_BALLS = 200

PHASE_NAMES = {0: "powerplay", 1: "middle", 2: "death"}

BOWLER_WICKET_KINDS = {
    "bowled", "caught", "lbw", "stumped", "caught and bowled", "hit wicket",
}


def _shrink(rae_per100, n, k=SHRINKAGE_K):
    return (n / (n + k)) * rae_per100


def aggregate_batters(df: pd.DataFrame) -> pd.DataFrame:
    """
    df must have: batter, season, phase, runs_batter, xRuns, is_wicket, player_out, xWicket
    Only batter-faced balls (no wides).
    """
    rows = []
    for batter, bdf in df.groupby("batter"):
        balls = len(bdf)
        if balls < MIN_BALLS:
            continue
        rae_total = float((bdf["runs_batter"] - bdf["xRuns"]).sum())
        rae_per100 = rae_total / balls * 100
        rae_shrunk = _shrink(rae_per100, balls)

        # dismissals: striker was dismissed
        dismissed = bdf["is_wicket"] & (bdf["player_out"] == batter)
        dismissals_saved = float((bdf["xWicket"] - dismissed.astype(float)).sum())

        # phase breakdown
        by_phase = {}
        for ph, name in PHASE_NAMES.items():
            phdf = bdf[bdf["phase"] == ph]
            n = len(phdf)
            if n == 0:
                by_phase[name] = None
            else:
                r = float((phdf["runs_batter"] - phdf["xRuns"]).sum())
                by_phase[name] = round(r / n * 100, 2)

        # season breakdown
        by_season = {}
        for season, sdf in bdf.groupby("season"):
            n = len(sdf)
            r = float((sdf["runs_batter"] - sdf["xRuns"]).sum())
            by_season[str(int(season))] = round(r / n * 100, 2)

        rows.append(
            {
                "name": batter,
                "role": "batter",
                "balls": balls,
                "rae_total": round(rae_total, 2),
                "rae_per100": round(rae_per100, 2),
                "rae_per100_shrunk": round(rae_shrunk, 2),
                "dismissals_saved": round(dismissals_saved, 2),
                "by_phase": by_phase,
                "by_season": by_season,
            }
        )
    return pd.DataFrame(rows)


def aggregate_bowlers(batter_df: pd.DataFrame, all_df: pd.DataFrame) -> pd.DataFrame:
    """
    batter_df: batter-faced balls (with xRuns/xWicket — for runs-saved metric).
    all_df: all balls including wides/no-balls (for economy/volume).

    Wicket credit: only bowler-attributable kinds.
    """
    rows = []

    # For runs-saved we use the batter-faced balls per bowler
    batter_by_bowler = batter_df.groupby("bowler")

    for bowler, bdf in batter_by_bowler:
        # Volume: use all deliveries bowled (for context) but runs-saved from batter-faced
        balls_batter_faced = len(bdf)
        if balls_batter_faced < MIN_BALLS:
            continue

        runs_saved_total = float((bdf["xRuns"] - bdf["runs_batter"]).sum())
        runs_saved_per100 = runs_saved_total / balls_batter_faced * 100
        runs_saved_shrunk = _shrink(runs_saved_per100, balls_batter_faced)

        # Bowler-attributable wickets
        is_bowler_wkt = bdf["is_wicket"] & bdf["wicket_kind"].isin(BOWLER_WICKET_KINDS)
        wickets_above_exp = float((is_bowler_wkt.astype(float) - bdf["xWicket"]).sum())

        # Phase breakdown
        by_phase = {}
        for ph, name in PHASE_NAMES.items():
            phdf = bdf[bdf["phase"] == ph]
            n = len(phdf)
            if n == 0:
                by_phase[name] = None
            else:
                r = float((phdf["xRuns"] - phdf["runs_batter"]).sum())
                by_phase[name] = round(r / n * 100, 2)

        by_season = {}
        for season, sdf in bdf.groupby("season"):
            n = len(sdf)
            r = float((sdf["xRuns"] - sdf["runs_batter"]).sum())
            by_season[str(int(season))] = round(r / n * 100, 2)

        rows.append(
            {
                "name": bowler,
                "role": "bowler",
                "balls": balls_batter_faced,
                "runs_saved_total": round(runs_saved_total, 2),
                "runs_saved_per100": round(runs_saved_per100, 2),
                "runs_saved_per100_shrunk": round(runs_saved_shrunk, 2),
                "wickets_above_expected": round(wickets_above_exp, 2),
                "rae_total": round(-runs_saved_total, 2),  # alias for unified sort
                "rae_per100": round(-runs_saved_per100, 2),
                "rae_per100_shrunk": round(-runs_saved_shrunk, 2),
                "by_phase": by_phase,
                "by_season": by_season,
            }
        )
    return pd.DataFrame(rows)


def run():
    OUT.mkdir(exist_ok=True)

    feat_path = OUT / "features_with_xruns.parquet"
    print(f"Loading {feat_path}...")
    df = pd.read_parquet(feat_path)
    print(f"  {len(df):,} batter-faced balls")

    # Load all-balls (with wides) for bowler total volume
    all_path = OUT / "features_all.parquet"
    if all_path.exists():
        all_df = pd.read_parquet(all_path)
    else:
        all_df = df  # fallback

    print("Aggregating batters...")
    batter_df_agg = aggregate_batters(df)
    print(f"  {len(batter_df_agg)} batters with >={MIN_BALLS} balls")

    print("Aggregating bowlers...")
    bowler_df_agg = aggregate_bowlers(df, all_df)
    print(f"  {len(bowler_df_agg)} bowlers with >={MIN_BALLS} balls")

    players = pd.concat([batter_df_agg, bowler_df_agg], ignore_index=True)
    players_list = players.to_dict(orient="records")

    out_path = OUT / "players.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(players_list, f, indent=2, cls=_NaNSafeEncoder)
    print(f"Saved {len(players_list)} player records -> {out_path}")
    return players


if __name__ == "__main__":
    run()
