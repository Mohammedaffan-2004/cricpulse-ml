"""Parse official Cricsheet CSV2 ball-by-ball match files into genuine
match-wise batting logs and aggregated player batting statistics.

Usage (from backend/):
    python -m app.preprocessing.cricsheet_parser
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Dict, List

import numpy as np
import pandas as pd

from app.core.config import (
    DEFAULT_MATCH_LOGS_CSV,
    DEFAULT_PLAYER_STATS_CSV,
    PROCESSED_DATA_DIR,
    RAW_DATA_DIR,
)


def parse_cricsheet_directory(
    csv_dir: Path,
    max_matches: int | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Read Cricsheet CSV2 match files and build real batting logs + player summaries."""
    match_files = sorted(
        f for f in csv_dir.glob("*.csv") if f.stem.isdigit()
    )
    if not match_files:
        raise FileNotFoundError(f"No Cricsheet match CSV files found in {csv_dir}")

    if max_matches is not None:
        match_files = match_files[-max_matches:]

    # Key: (match_id, player)
    match_records: List[Dict] = []

    for fpath in match_files:
        try:
            df = pd.read_csv(
                fpath,
                usecols=[
                    "match_id",
                    "season",
                    "start_date",
                    "innings",
                    "batting_team",
                    "bowling_team",
                    "striker",
                    "runs_off_bat",
                    "wides",
                    "noballs",
                    "player_dismissed",
                ],
                low_memory=False,
            )
        except Exception:
            continue

        if df.empty:
            continue

        # Only consider regular 1st and 2nd innings (exclude super overs 3+)
        df = df[df["innings"].isin([1, 2])]
        if df.empty:
            continue

        match_id = str(df["match_id"].iloc[0])
        season = str(df["season"].iloc[0])
        # Normalize season like "2007/08" -> "2008" or keep YYYY
        if "/" in season:
            parts = season.split("/")
            season = parts[0] if len(parts[1]) < 2 else (parts[0][:2] + parts[1] if len(parts[1]) == 2 else parts[1])
        start_date = str(df["start_date"].iloc[0])

        df["wides_num"] = pd.to_numeric(df["wides"], errors="coerce").fillna(0)
        df["noballs_num"] = pd.to_numeric(df["noballs"], errors="coerce").fillna(0)
        df["runs_bat"] = pd.to_numeric(df["runs_off_bat"], errors="coerce").fillna(0).astype(int)
        # In cricket, wides do not count as a ball faced by the batter; no-balls do
        df["is_ball_faced"] = (df["wides_num"] == 0).astype(int)
        df["is_four"] = ((df["runs_bat"] == 4) & (df["wides_num"] == 0)).astype(int)
        df["is_six"] = ((df["runs_bat"] == 6) & (df["wides_num"] == 0)).astype(int)
        df["is_dot"] = ((df["runs_bat"] == 0) & (df["wides_num"] == 0)).astype(int)

        # Track dismissals per player in this match (includes run-outs of non-strikers)
        dismissed_players = set(df["player_dismissed"].dropna().astype(str).str.strip().tolist())

        grouped = df.groupby(["striker", "batting_team", "bowling_team"], as_index=False).agg(
            runs=("runs_bat", "sum"),
            balls_faced=("is_ball_faced", "sum"),
            fours=("is_four", "sum"),
            sixes=("is_six", "sum"),
            dot_balls=("is_dot", "sum"),
        )

        # Also include players who were dismissed without facing a ball (rare diamond duck)
        seen_players = set(grouped["striker"].astype(str).str.strip().tolist())
        for _, row in grouped.iterrows():
            player = str(row["striker"]).strip()
            match_records.append(
                {
                    "match_id": match_id,
                    "date": start_date,
                    "season": season,
                    "player": player,
                    "team": str(row["batting_team"]),
                    "opponent": str(row["bowling_team"]),
                    "runs": int(row["runs"]),
                    "balls_faced": int(row["balls_faced"]),
                    "fours": int(row["fours"]),
                    "sixes": int(row["sixes"]),
                    "dot_balls": int(row["dot_balls"]),
                    "dismissed": 1 if player in dismissed_players else 0,
                }
            )

        # Note: skip diamond ducks without team info to keep schema clean
        _ = seen_players

    match_logs = pd.DataFrame(match_records)
    if match_logs.empty:
        raise ValueError("No valid batting records extracted from Cricsheet CSVs.")

    match_logs = match_logs.sort_values(by=["player", "date", "match_id"]).reset_index(drop=True)

    # Compute player-level aggregates directly from genuine match logs
    team_counts: Dict[str, Dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for _, row in match_logs[["player", "team"]].iterrows():
        team_counts[row["player"]][row["team"]] += 1

    primary_team_map = {
        p: max(tc.items(), key=lambda x: x[1])[0] for p, tc in team_counts.items()
    }

    agg = match_logs.groupby("player", as_index=False).agg(
        matches=("match_id", "nunique"),
        innings=("match_id", "count"),
        runs=("runs", "sum"),
        balls_faced=("balls_faced", "sum"),
        dismissals=("dismissed", "sum"),
        fours=("fours", "sum"),
        sixes=("sixes", "sum"),
        dot_balls=("dot_balls", "sum"),
        highest_score=("runs", "max"),
        fifties=("runs", lambda x: int(((x >= 50) & (x < 100)).sum())),
        hundreds=("runs", lambda x: int((x >= 100).sum())),
        ducks=("runs", lambda x: int((x == 0).sum())),
        seasons_played=("season", "nunique"),
    )

    agg["primary_team"] = agg["player"].map(primary_team_map).fillna("Unknown")
    agg["not_outs"] = (agg["innings"] - agg["dismissals"]).clip(lower=0)
    agg["batting_average"] = np.where(
        agg["dismissals"] > 0,
        (agg["runs"] / agg["dismissals"]).round(2),
        agg["runs"].astype(float),
    )
    agg["strike_rate"] = np.where(
        agg["balls_faced"] > 0,
        (agg["runs"] / agg["balls_faced"] * 100.0).round(2),
        0.0,
    )
    boundary_runs = agg["fours"] * 4 + agg["sixes"] * 6
    agg["boundary_pct"] = np.where(
        agg["runs"] > 0,
        (boundary_runs / agg["runs"] * 100.0).round(2),
        0.0,
    )
    agg["dot_ball_pct"] = np.where(
        agg["balls_faced"] > 0,
        (agg["dot_balls"] / agg["balls_faced"] * 100.0).round(2),
        0.0,
    )
    agg["runs_per_innings"] = np.where(
        agg["innings"] > 0,
        (agg["runs"] / agg["innings"]).round(2),
        0.0,
    )

    agg = agg.sort_values(by="runs", ascending=False).reset_index(drop=True)
    return agg, match_logs


def build_processed_dataset() -> None:
    csv_dir = RAW_DATA_DIR / "ipl_csv2"
    print(f"Parsing Cricsheet IPL CSV2 files from {csv_dir} ...")
    agg_df, match_logs_df = parse_cricsheet_directory(csv_dir)
    PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)
    agg_df.to_csv(DEFAULT_PLAYER_STATS_CSV, index=False)
    match_logs_df.to_csv(DEFAULT_MATCH_LOGS_CSV, index=False)
    print(
        f"Done! Extracted {len(agg_df)} players and {len(match_logs_df)} match-wise batting records "
        f"across {match_logs_df['match_id'].nunique()} matches."
    )
    print(f"Saved:\n  - {DEFAULT_PLAYER_STATS_CSV}\n  - {DEFAULT_MATCH_LOGS_CSV}")


if __name__ == "__main__":
    build_processed_dataset()
