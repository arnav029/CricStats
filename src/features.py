"""
features.py — Replay each innings ball-by-ball to build the situation vector.

Only includes batter-faced balls (legal deliveries + no-balls; excludes wides).
Adds the outcome label used for model training.
"""

from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).parent.parent

BOWLER_WICKET_KINDS = {
    "bowled",
    "caught",
    "lbw",
    "stumped",
    "caught and bowled",
    "hit wicket",
}

OUTCOME_LABEL = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 6: 5, "W": 6}
LABEL_TO_RUNS = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 0}  # label → runs value


def _phase(over: int) -> int:
    if over <= 5:
        return 0  # powerplay
    if over <= 14:
        return 1  # middle
    return 2  # death


def build_features(raw_df: pd.DataFrame) -> pd.DataFrame:
    # Work per match, per innings
    all_innings = []

    for (match_id, inn_num), inn_df in raw_df.groupby(
        ["match_id", "innings_num"], sort=False
    ):
        inn_df = inn_df.copy().reset_index(drop=True)

        # Target for innings 2: innings 1 total (including extras)
        if inn_num == 2:
            inn1 = raw_df[
                (raw_df["match_id"] == match_id) & (raw_df["innings_num"] == 1)
            ]
            target = int(inn1["runs_total"].sum()) + 1
        else:
            target = None

        # Replay state
        runs_so_far = 0
        wickets_lost = 0
        legal_balls = 0  # counts legal balls + no-balls (not wides) for run rate
        partnership_runs = 0
        partnership_balls = 0
        batter_first_ball: dict[str, int] = {}  # batter → batting position (1-indexed)
        batting_order_counter = 0
        balls_since_boundary = 0
        dot_streak = 0  # dot ball streak for current batter

        rows_out = []
        for _, row in inn_df.iterrows():
            is_wide = row["is_wide"]
            is_noball = row["is_noball"]
            runs_b = row["runs_batter"]
            runs_t = row["runs_total"]
            over = row["over"]
            batter = row["batter"]
            is_wicket = row["is_wicket"]
            wicket_kind = row["wicket_kind"]

            # Register batter order
            if batter not in batter_first_ball:
                batting_order_counter += 1
                batter_first_ball[batter] = batting_order_counter

            batting_position = batter_first_ball[batter]

            # Compute situation at the START of this delivery (before outcome)
            balls_remaining_chase = max(0, 120 - legal_balls) if inn_num == 2 else 0
            crr = (runs_so_far / (legal_balls / 6)) if legal_balls > 0 else 0.0

            if inn_num == 2 and target is not None:
                runs_req = max(0, target - runs_so_far)
                rrr = (
                    (runs_req / (balls_remaining_chase / 6))
                    if balls_remaining_chase > 0
                    else 99.0
                )
                wickets_in_hand = 10 - wickets_lost
            else:
                runs_req = 0
                rrr = 0.0
                wickets_in_hand = 10 - wickets_lost

            feat = {
                "match_id": row["match_id"],
                "season": row["season"],
                "date": row["date"],
                "venue": row["venue"],
                "innings_num": inn_num,
                "batting_team": row["batting_team"],
                "bowling_team": row["bowling_team"],
                "batter": batter,
                "bowler": row["bowler"],
                "over": over,
                "ball_in_over": row["ball_in_over"],
                "phase": _phase(over),
                "balls_bowled": legal_balls,
                "wickets_lost": wickets_lost,
                "batting_position": batting_position,
                "current_run_rate": round(crr, 4),
                "partnership_runs": partnership_runs,
                "partnership_balls": partnership_balls,
                "runs_required": runs_req,
                "balls_remaining": balls_remaining_chase,
                "required_run_rate": round(rrr, 4),
                "wickets_in_hand": wickets_in_hand,
                "balls_since_boundary": balls_since_boundary,
                "dot_ball_streak": dot_streak,
                # raw outcome fields
                "runs_batter": runs_b,
                "runs_total": runs_t,
                "is_wide": is_wide,
                "is_noball": is_noball,
                "is_wicket": is_wicket,
                "wicket_kind": wicket_kind,
                "player_out": row["player_out"],
            }

            # Compute outcome label (for batter-faced balls only; wides excluded below)
            if is_wicket and row["player_out"] == batter:
                outcome_raw = "W"
            else:
                outcome_raw = min(runs_b, 6)
                if runs_b == 5:
                    outcome_raw = 4  # fold 5-run boundary into 4

            feat["outcome_raw"] = str(outcome_raw)
            feat["outcome_label"] = OUTCOME_LABEL.get(outcome_raw, 0)

            # Is this a bowler-attributable wicket?
            feat["bowler_wicket"] = is_wicket and wicket_kind in BOWLER_WICKET_KINDS

            rows_out.append(feat)

            # --- Update state ---
            if not is_wide:
                legal_balls += 1
                partnership_balls += 1
                runs_so_far += runs_t
                partnership_runs += runs_t

                if runs_b in (4, 6):
                    balls_since_boundary = 0
                else:
                    balls_since_boundary += 1

                if runs_b == 0 and not is_wicket:
                    dot_streak += 1
                else:
                    dot_streak = 0

                if is_wicket:
                    wickets_lost += 1
                    partnership_runs = 0
                    partnership_balls = 0
                    dot_streak = 0
            else:
                runs_so_far += runs_t  # wide extras still count to score

        all_innings.append(pd.DataFrame(rows_out))

    feat_df = pd.concat(all_innings, ignore_index=True)

    # Batter-faced subset (exclude wides for model training / metrics)
    batter_faced = feat_df[~feat_df["is_wide"]].copy()
    return batter_faced, feat_df  # return both; feat_df has all balls for bowler economy


if __name__ == "__main__":
    from parse import parse_all

    print("Parsing...")
    raw = parse_all()
    print(f"Raw deliveries: {len(raw):,}")
    print("Building features...")
    batter_df, all_df = build_features(raw)
    print(f"Batter-faced balls: {len(batter_df):,}")
    print(f"All balls (incl. wides): {len(all_df):,}")
    print(batter_df.dtypes)
    print(batter_df.head(3).to_string())

    out = ROOT / "out"
    out.mkdir(exist_ok=True)
    batter_df.to_parquet(out / "features_batter.parquet", index=False)
    all_df.to_parquet(out / "features_all.parquet", index=False)
    print(f"Saved features to {out}/"  )
