"""
validate.py — Sanity checks on the xRuns pipeline output.
"""

import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent.parent
OUT = ROOT / "out"


def run():
    players_path = OUT / "players.json"
    feat_path = OUT / "features_with_xruns.parquet"

    players = json.load(open(players_path))
    batters = [p for p in players if p["role"] == "batter"]
    bowlers = [p for p in players if p["role"] == "bowler"]

    print("=" * 60)
    print("SANITY CHECK 1 — Top 15 batters by RAE/100 (shrunk)")
    print("=" * 60)
    top_bat = sorted(batters, key=lambda p: p["rae_per100_shrunk"], reverse=True)[:15]
    for i, p in enumerate(top_bat, 1):
        print(
            f"  {i:2d}. {p['name']:<25s}  RAE/100={p['rae_per100_shrunk']:+.2f}  balls={p['balls']:,}"
        )

    print()
    print("=" * 60)
    print("SANITY CHECK 2 — Top 15 bowlers by runs saved/100 (shrunk)")
    print("=" * 60)
    top_bowl = sorted(bowlers, key=lambda p: p["runs_saved_per100_shrunk"], reverse=True)[:15]
    for i, p in enumerate(top_bowl, 1):
        print(
            f"  {i:2d}. {p['name']:<25s}  saved/100={p['runs_saved_per100_shrunk']:+.2f}  balls={p['balls']:,}"
        )

    print()
    print("=" * 60)
    print("SANITY CHECK 3 — League-wide mean RAE ~ 0")
    print("=" * 60)
    df = pd.read_parquet(feat_path)
    league_mean_rae = (df["runs_batter"] - df["xRuns"]).mean()
    print(f"  Mean (runs_batter - xRuns) = {league_mean_rae:.6f}  (should be ~ 0)")

    print()
    print("=" * 60)
    print("SANITY CHECK 4 — Mean xRuns by phase (death > powerplay at 0 wickets)")
    print("=" * 60)
    for inn in [1, 2]:
        for wkts in [0, 3, 6]:
            sub = df[(df["innings_num"] == inn) & (df["wickets_lost"] == wkts)]
            if len(sub) == 0:
                continue
            phase_means = sub.groupby("phase")["xRuns"].mean()
            phase_str = "  ".join(
                f"{['PP','MD','DT'][ph]}={phase_means.get(ph, float('nan')):.3f}"
                for ph in [0, 1, 2]
            )
            print(f"  Inn={inn}  wkts={wkts}  {phase_str}")

    print()
    print("=" * 60)
    print("SANITY CHECK 5 — Calibration spot-check")
    print("=" * 60)
    df["bucket"] = pd.qcut(df["xRuns"], q=10, duplicates="drop")
    cal = df.groupby("bucket").agg(mean_xruns=("xRuns", "mean"), mean_actual=("runs_batter", "mean"))
    print(cal.to_string())


if __name__ == "__main__":
    run()
