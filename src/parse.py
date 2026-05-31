"""
parse.py — JSON → ball-level DataFrame.

Each row is one delivery (including wides/no-balls).
Wides are flagged via is_wide=True so downstream code can exclude them for batter-faced metrics.
"""

import json
import os
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).parent.parent
DATA_DIR = ROOT / "ipl_json"


def parse_match(path: Path) -> list[dict]:
    with open(path, encoding="utf-8") as f:
        data = json.load(f)

    info = data["info"]
    match_id = path.stem
    season = info.get("season", "unknown")
    if isinstance(season, str) and "/" in season:
        season = int(season.split("/")[0])
    season = int(season)
    date = info.get("dates", [""])[0]
    venue = info.get("venue", "unknown")
    teams = info.get("teams", [])

    rows = []
    for inn_idx, innings in enumerate(data.get("innings", []), start=1):
        batting_team = innings.get("team", "")
        bowling_team = next((t for t in teams if t != batting_team), "")
        for over_data in innings.get("overs", []):
            over = over_data["over"]
            for ball_idx, d in enumerate(over_data.get("deliveries", [])):
                extras = d.get("extras", {})
                is_wide = "wides" in extras
                is_noball = "noballs" in extras
                extras_wide = extras.get("wides", 0)
                extras_noball = extras.get("noballs", 0)
                extras_byes = extras.get("byes", 0)
                extras_legbyes = extras.get("legbyes", 0)

                wickets = d.get("wickets", [])
                is_wicket = len(wickets) > 0
                wicket_kind = wickets[0].get("kind", "") if wickets else ""
                player_out = wickets[0].get("player_out", "") if wickets else ""

                rows.append(
                    {
                        "match_id": match_id,
                        "season": season,
                        "date": date,
                        "venue": venue,
                        "innings_num": inn_idx,
                        "batting_team": batting_team,
                        "bowling_team": bowling_team,
                        "over": over,
                        "ball_in_over": ball_idx,
                        "batter": d.get("batter", ""),
                        "bowler": d.get("bowler", ""),
                        "non_striker": d.get("non_striker", ""),
                        "runs_batter": d["runs"]["batter"],
                        "runs_extras": d["runs"]["extras"],
                        "runs_total": d["runs"]["total"],
                        "extras_wide": extras_wide,
                        "extras_noball": extras_noball,
                        "extras_byes": extras_byes,
                        "extras_legbyes": extras_legbyes,
                        "is_wide": is_wide,
                        "is_noball": is_noball,
                        "is_wicket": is_wicket,
                        "wicket_kind": wicket_kind,
                        "player_out": player_out,
                    }
                )
    return rows


def parse_all(data_dir: Path = DATA_DIR) -> pd.DataFrame:
    all_rows = []
    files = sorted(data_dir.glob("*.json"))
    for path in files:
        try:
            all_rows.extend(parse_match(path))
        except Exception as e:
            print(f"  SKIP {path.name}: {e}", file=sys.stderr)

    df = pd.DataFrame(all_rows)
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    return df


if __name__ == "__main__":
    print("Parsing all matches...")
    df = parse_all()
    print(f"Total deliveries: {len(df):,}")
    print(f"Seasons: {sorted(df['season'].unique())}")
    print(f"Matches: {df['match_id'].nunique():,}")
    print(df.head(3).to_string())
    out = ROOT / "out" / "raw_balls.parquet"
    out.parent.mkdir(exist_ok=True)
    df.to_parquet(out, index=False)
    print(f"Saved -> {out}")
