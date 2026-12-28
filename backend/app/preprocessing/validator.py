"""Dataset CSV validation and cleaning utilities.

Supports two genuine dataset granularities:
1. Match-wise batting logs (supports true match-wise consistency analysis).
   Required columns: match_id, player, runs, balls_faced
   Optional columns: date, season, team, opponent, fours, sixes, dismissed, dot_balls
2. Player-level aggregate statistics.
   Required columns: player, matches, runs, balls_faced
   Optional columns: innings, dismissals, not_outs, fours, sixes, highest_score,
                     fifties, hundreds, ducks, batting_average, strike_rate,
                     boundary_pct, dot_ball_pct, primary_team, seasons_played
"""

from __future__ import annotations

import io
from typing import Any, Dict, List, Tuple

import numpy as np
import pandas as pd

from app.schemas.models import DatasetValidationReport

MATCH_WISE_REQUIRED = {"match_id", "player", "runs", "balls_faced"}
AGGREGATE_REQUIRED = {"player", "matches", "runs", "balls_faced"}

NUMERIC_COLUMNS = {
    "matches",
    "innings",
    "runs",
    "balls_faced",
    "dismissals",
    "not_outs",
    "fours",
    "sixes",
    "highest_score",
    "fifties",
    "hundreds",
    "ducks",
    "dot_balls",
    "batting_average",
    "strike_rate",
    "boundary_pct",
    "dot_ball_pct",
    "seasons_played",
    "dismissed",
}


def normalize_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize column names to lowercase snake_case."""
    rename_map = {}
    for col in df.columns:
        clean = str(col).strip().lower().replace(" ", "_").replace("-", "_")
        # Friendly aliases commonly seen in Kaggle cricket CSVs
        aliases = {
            "player_name": "player",
            "batsman": "player",
            "batter": "player",
            "mat": "matches",
            "inns": "innings",
            "bf": "balls_faced",
            "balls": "balls_faced",
            "ave": "batting_average",
            "avg": "batting_average",
            "sr": "strike_rate",
            "4s": "fours",
            "6s": "sixes",
            "hs": "highest_score",
            "no": "not_outs",
            "50": "fifties",
            "100": "hundreds",
            "0": "ducks",
            "team": "primary_team",
        }
        rename_map[col] = aliases.get(clean, clean)
    return df.rename(columns=rename_map)


def detect_dataset_type(columns: List[str]) -> Tuple[str, List[str]]:
    """Determine whether columns match match-wise or aggregate schema."""
    col_set = set(columns)
    if MATCH_WISE_REQUIRED.issubset(col_set):
        return "match_wise", []
    if AGGREGATE_REQUIRED.issubset(col_set):
        return "aggregate", []

    # Return missing columns relative to the closer schema
    missing_match = sorted(MATCH_WISE_REQUIRED - col_set)
    missing_agg = sorted(AGGREGATE_REQUIRED - col_set)
    if len(missing_match) < len(missing_agg):
        return "invalid", missing_match
    return "invalid", missing_agg


def _safe_preview(df: pd.DataFrame, limit: int = 10) -> List[Dict[str, Any]]:
    preview_df = df.head(limit).copy()
    records: List[Dict[str, Any]] = []
    for _, row in preview_df.iterrows():
        rec: Dict[str, Any] = {}
        for col in preview_df.columns:
            val = row[col]
            if pd.isna(val):
                rec[col] = None
            elif isinstance(val, (np.integer,)):
                rec[col] = int(val)
            elif isinstance(val, (np.floating,)):
                rec[col] = round(float(val), 2)
            else:
                rec[col] = str(val)
        records.append(rec)
    return records


def validate_csv_bytes(content: bytes, filename: str) -> Tuple[DatasetValidationReport, pd.DataFrame | None]:
    """Validate uploaded CSV bytes and return a detailed report plus normalized DataFrame."""
    if not filename.lower().endswith(".csv"):
        return (
            DatasetValidationReport(
                filename=filename,
                is_valid=False,
                dataset_type="invalid",
                row_count=0,
                column_count=0,
                columns=[],
                missing_required_columns=[],
                missing_values={},
                total_missing_cells=0,
                duplicate_rows=0,
                errors=["Only CSV files (.csv) are supported."],
            ),
            None,
        )

    if not content or len(content.strip()) == 0:
        return (
            DatasetValidationReport(
                filename=filename,
                is_valid=False,
                dataset_type="invalid",
                row_count=0,
                column_count=0,
                columns=[],
                missing_required_columns=[],
                missing_values={},
                total_missing_cells=0,
                duplicate_rows=0,
                errors=["The uploaded file is empty."],
            ),
            None,
        )

    try:
        df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        return (
            DatasetValidationReport(
                filename=filename,
                is_valid=False,
                dataset_type="invalid",
                row_count=0,
                column_count=0,
                columns=[],
                missing_required_columns=[],
                missing_values={},
                total_missing_cells=0,
                duplicate_rows=0,
                errors=[f"Unable to parse CSV file: {exc}"],
            ),
            None,
        )

    if df.empty or len(df.columns) == 0:
        return (
            DatasetValidationReport(
                filename=filename,
                is_valid=False,
                dataset_type="invalid",
                row_count=0,
                column_count=len(df.columns),
                columns=[str(c) for c in df.columns],
                missing_required_columns=[],
                missing_values={},
                total_missing_cells=0,
                duplicate_rows=0,
                errors=["CSV file contains no data rows."],
            ),
            None,
        )

    df = normalize_columns(df)
    columns = [str(c) for c in df.columns]
    dataset_type, missing_required = detect_dataset_type(columns)

    missing_values = {str(col): int(count) for col, count in df.isna().sum().items() if int(count) > 0}
    total_missing = int(sum(missing_values.values()))
    duplicate_rows = int(df.duplicated().sum())

    warnings: List[str] = []
    errors: List[str] = []

    if dataset_type == "invalid":
        errors.append(
            "Missing required columns. Upload either a match-wise batting CSV "
            f"({', '.join(sorted(MATCH_WISE_REQUIRED))}) or a player aggregate CSV "
            f"({', '.join(sorted(AGGREGATE_REQUIRED))})."
        )
    else:
        # Check numeric coercion issues on required numeric columns
        req_numeric = [c for c in ("matches", "runs", "balls_faced") if c in df.columns]
        for col in req_numeric:
            coerced = pd.to_numeric(df[col], errors="coerce")
            bad_count = int(coerced.isna().sum() - df[col].isna().sum())
            if bad_count > 0:
                warnings.append(
                    f"Column '{col}' contains {bad_count} non-numeric value(s) that will be coerced during preprocessing."
                )

    if total_missing > 0:
        warnings.append(f"Detected {total_missing} missing cell(s) across {len(missing_values)} column(s).")
    if duplicate_rows > 0:
        warnings.append(f"Detected {duplicate_rows} duplicate row(s). Duplicates will be removed when loading.")
    if dataset_type == "aggregate":
        warnings.append(
            "Aggregate dataset detected: match-wise Consistency Analyzer requires match-level logs and will be marked unavailable for this upload."
        )

    report = DatasetValidationReport(
        filename=filename,
        is_valid=dataset_type != "invalid",
        dataset_type=dataset_type,
        row_count=int(len(df)),
        column_count=int(len(columns)),
        columns=columns,
        missing_required_columns=missing_required,
        missing_values=missing_values,
        total_missing_cells=total_missing,
        duplicate_rows=duplicate_rows,
        warnings=warnings,
        errors=errors,
        preview=_safe_preview(df, limit=10),
    )
    return report, df if report.is_valid else None


def aggregate_from_match_logs(match_df: pd.DataFrame) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Clean match-wise batting logs and derive genuine player aggregate statistics."""
    df = match_df.copy()
    df = df.drop_duplicates().copy()

    df["player"] = df["player"].astype(str).str.strip()
    df = df[df["player"] != ""]
    df["match_id"] = df["match_id"].astype(str).str.strip()

    for col in ("runs", "balls_faced", "fours", "sixes", "dismissed", "dot_balls"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).clip(lower=0).astype(int)
        else:
            df[col] = 0

    if "date" not in df.columns:
        df["date"] = ""
    else:
        df["date"] = df["date"].fillna("").astype(str)

    if "season" not in df.columns:
        df["season"] = df["date"].str[:4].replace("", "Unknown")
    else:
        df["season"] = df["season"].fillna("Unknown").astype(str)

    if "team" not in df.columns:
        df["team"] = "Unknown"
    else:
        df["team"] = df["team"].fillna("Unknown").astype(str)

    if "opponent" not in df.columns:
        df["opponent"] = "Unknown"
    else:
        df["opponent"] = df["opponent"].fillna("Unknown").astype(str)

    df = df.sort_values(by=["player", "date", "match_id"]).reset_index(drop=True)

    # Aggregate per player
    def _most_common(series: pd.Series) -> str:
        s = series[series != "Unknown"]
        if s.empty:
            return "Unknown"
        return str(s.mode().iloc[0])

    grouped = df.groupby("player", as_index=False).agg(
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
        primary_team=("team", _most_common),
    )

    grouped["not_outs"] = (grouped["innings"] - grouped["dismissals"]).clip(lower=0)
    grouped["batting_average"] = np.where(
        grouped["dismissals"] > 0,
        (grouped["runs"] / grouped["dismissals"]).round(2),
        grouped["runs"].astype(float),
    )
    grouped["strike_rate"] = np.where(
        grouped["balls_faced"] > 0,
        (grouped["runs"] / grouped["balls_faced"] * 100.0).round(2),
        0.0,
    )
    grouped["boundary_runs"] = grouped["fours"] * 4 + grouped["sixes"] * 6
    grouped["boundary_pct"] = np.where(
        grouped["runs"] > 0,
        (grouped["boundary_runs"] / grouped["runs"] * 100.0).round(2),
        0.0,
    )
    grouped["dot_ball_pct"] = np.where(
        grouped["balls_faced"] > 0,
        (grouped["dot_balls"] / grouped["balls_faced"] * 100.0).round(2),
        0.0,
    )
    grouped["runs_per_innings"] = np.where(
        grouped["innings"] > 0,
        (grouped["runs"] / grouped["innings"]).round(2),
        0.0,
    )

    grouped = grouped.drop(columns=["boundary_runs"]).sort_values(by="runs", ascending=False).reset_index(drop=True)
    return grouped, df


def clean_aggregate_stats(agg_df: pd.DataFrame) -> pd.DataFrame:
    """Clean a player-level aggregate CSV and compute missing derived metrics."""
    df = agg_df.copy().drop_duplicates().copy()
    df["player"] = df["player"].astype(str).str.strip()
    df = df[df["player"] != ""]

    for col in ("matches", "runs", "balls_faced"):
        df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).clip(lower=0).astype(int)

    if "innings" not in df.columns:
        df["innings"] = df["matches"]
    else:
        df["innings"] = pd.to_numeric(df["innings"], errors="coerce").fillna(df["matches"]).clip(lower=0).astype(int)

    if "dismissals" not in df.columns:
        if "not_outs" in df.columns:
            df["not_outs"] = pd.to_numeric(df["not_outs"], errors="coerce").fillna(0).clip(lower=0).astype(int)
            df["dismissals"] = (df["innings"] - df["not_outs"]).clip(lower=0)
        else:
            df["dismissals"] = df["innings"]
            df["not_outs"] = 0
    else:
        df["dismissals"] = pd.to_numeric(df["dismissals"], errors="coerce").fillna(df["innings"]).clip(lower=0).astype(int)
        df["not_outs"] = (df["innings"] - df["dismissals"]).clip(lower=0)

    for col in ("fours", "sixes", "highest_score", "fifties", "hundreds", "ducks", "dot_balls", "seasons_played"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0).clip(lower=0).astype(int)
        else:
            df[col] = 0

    if "primary_team" not in df.columns:
        df["primary_team"] = "Unknown"
    else:
        df["primary_team"] = df["primary_team"].fillna("Unknown").astype(str)

    if "batting_average" in df.columns:
        df["batting_average"] = pd.to_numeric(df["batting_average"], errors="coerce").fillna(0.0).round(2)
    else:
        df["batting_average"] = np.where(
            df["dismissals"] > 0,
            (df["runs"] / df["dismissals"]).round(2),
            df["runs"].astype(float),
        )

    if "strike_rate" in df.columns:
        df["strike_rate"] = pd.to_numeric(df["strike_rate"], errors="coerce").fillna(0.0).round(2)
    else:
        df["strike_rate"] = np.where(
            df["balls_faced"] > 0,
            (df["runs"] / df["balls_faced"] * 100.0).round(2),
            0.0,
        )

    if "boundary_pct" in df.columns:
        df["boundary_pct"] = pd.to_numeric(df["boundary_pct"], errors="coerce").fillna(0.0).round(2)
    else:
        boundary_runs = df["fours"] * 4 + df["sixes"] * 6
        df["boundary_pct"] = np.where(
            df["runs"] > 0,
            (boundary_runs / df["runs"] * 100.0).round(2),
            0.0,
        )

    if "dot_ball_pct" in df.columns:
        df["dot_ball_pct"] = pd.to_numeric(df["dot_ball_pct"], errors="coerce").fillna(0.0).round(2)
    else:
        df["dot_ball_pct"] = np.where(
            df["balls_faced"] > 0,
            (df["dot_balls"] / df["balls_faced"] * 100.0).round(2),
            0.0,
        )

    df["runs_per_innings"] = np.where(
        df["innings"] > 0,
        (df["runs"] / df["innings"]).round(2),
        0.0,
    )

    return df.sort_values(by="runs", ascending=False).reset_index(drop=True)
