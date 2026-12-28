"""Cricket Player Performance Consistency Analyzer.

Uses genuine match-wise batting logs ONLY. Does NOT fabricate match-level
consistency from season-level or career aggregate statistics.

Mathematical Methodology (documented for MCA mini project report):
-------------------------------------------------------------------
Given a player's chronological match-wise scores R = [r_1, r_2, ..., r_n]:

1. Central Tendency & Dispersion:
   - Mean runs:  mu = (1/n) * sum(r_i)
   - Sample Standard Deviation: sigma = sqrt( (1/(n-1)) * sum((r_i - mu)^2) )
   - Coefficient of Variation (CV): CV = sigma / mu   (if mu > 0 else 0)
   - Interquartile Range (IQR): Q3 - Q1

2. Reliability Ratios:
   - 20+ Run Consistency Rate (p20): fraction of innings with r_i >= 20
   - Single-Digit Failure Rate (p_low): fraction of innings with r_i < 10

3. Composite Consistency Score (0 to 100):
   We map CV into a bounded stability component:
       stability = max(0, min(100, 100 / (1 + CV)))
   We combine stability with reliable scoring rate and non-failure rate:
       Score = 0.50 * stability + 0.30 * (p20 * 100) + 0.20 * ((1 - p_low) * 100)

   Interpretation Tiers:
   - 70 - 100: Elite
   - 55 - 69.9: High
   - 40 - 54.9: Moderate
   -  0 - 39.9: Volatile

4. Trend Detection (Ordinary Least Squares slope + Split-Half comparison):
   Fit a linear trend line r_i = m * i + b over chronological innings index i = 0..n-1.
   To avoid false positives from small noise, classify using slope magnitude:
   - Improving: slope >= +0.12 runs/innings
   - Declining: slope <= -0.12 runs/innings
   - Stable:    -0.12 < slope < +0.12 runs/innings
"""

from __future__ import annotations

from typing import Dict, List, Optional

import numpy as np
import pandas as pd

from app.schemas.models import ConsistencyResult

FORMULA_SUMMARY = (
    "Score = 0.50 * (100 / (1 + CV)) + 0.30 * (20+ Innings %) + 0.20 * (100 - Single-Digit %)"
)


def _tier_from_score(score: float) -> str:
    if score >= 70:
        return "Elite"
    if score >= 55:
        return "High"
    if score >= 40:
        return "Moderate"
    return "Volatile"


def _trend_from_slope(slope: float) -> str:
    if slope >= 0.12:
        return "Improving"
    if slope <= -0.12:
        return "Declining"
    return "Stable"


def analyze_player_consistency(
    player_name: str,
    player_logs: pd.DataFrame,
    window: int = 5,
    max_series_points: int = 40,
) -> Optional[ConsistencyResult]:
    """Compute documented match-wise consistency metrics for a single player."""
    if player_logs is None or player_logs.empty:
        return None

    df = player_logs.sort_values(by=["date", "match_id"]).reset_index(drop=True)
    runs = df["runs"].astype(float).to_numpy()
    n = len(runs)
    if n < 2:
        mean_val = float(runs[0]) if n == 1 else 0.0
        return ConsistencyResult(
            player=player_name,
            data_granularity="match_wise",
            innings_analyzed=n,
            mean_runs=round(mean_val, 2),
            std_dev_runs=0.0,
            coefficient_of_variation=0.0,
            iqr_runs=0.0,
            consistency_score=round(min(100.0, 50.0 + (20.0 if mean_val >= 20 else 0.0)), 2),
            consistency_tier="Moderate",
            trend="Stable",
            trend_slope=0.0,
            early_avg_runs=round(mean_val, 2),
            recent_avg_runs=round(mean_val, 2),
            twenty_plus_pct=100.0 if mean_val >= 20 else 0.0,
            single_digit_pct=100.0 if mean_val < 10 else 0.0,
            formula_summary=FORMULA_SUMMARY,
            rolling_series=[],
        )

    mean_runs = float(np.mean(runs))
    std_dev = float(np.std(runs, ddof=1))
    cv = float(std_dev / mean_runs) if mean_runs > 0 else 0.0
    q1, q3 = np.percentile(runs, [25, 75])
    iqr = float(q3 - q1)

    twenty_plus_pct = float(np.mean(runs >= 20) * 100.0)
    single_digit_pct = float(np.mean(runs < 10) * 100.0)

    stability = float(np.clip(100.0 / (1.0 + cv), 0.0, 100.0))
    consistency_score = float(
        np.clip(
            0.50 * stability + 0.30 * twenty_plus_pct + 0.20 * (100.0 - single_digit_pct),
            0.0,
            100.0,
        )
    )

    # Linear regression slope over chronological innings
    x = np.arange(n, dtype=float)
    slope = float(np.polyfit(x, runs, 1)[0])

    # Split-half average (comparing earlier half vs recent half)
    mid = max(1, n // 2)
    early_avg = float(np.mean(runs[:mid]))
    recent_avg = float(np.mean(runs[mid:]))

    # Rolling average series (most recent `max_series_points` innings for clear charting)
    rolling_vals = pd.Series(runs).rolling(window=min(window, n), min_periods=1).mean().to_numpy()
    trend_line = slope * x + (mean_runs - slope * np.mean(x))

    start_idx = max(0, n - max_series_points)
    rolling_series: List[Dict] = []
    for i in range(start_idx, n):
        row = df.iloc[i]
        rolling_series.append(
            {
                "index": i + 1,
                "date": str(row["date"]),
                "season": str(row["season"]),
                "runs": int(runs[i]),
                "rolling_avg": round(float(rolling_vals[i]), 2),
                "trend_line": round(float(trend_line[i]), 2),
                "strike_rate": round(
                    (float(row["runs"]) / float(row["balls_faced"]) * 100.0)
                    if float(row["balls_faced"]) > 0
                    else 0.0,
                    2,
                ),
            }
        )

    return ConsistencyResult(
        player=player_name,
        data_granularity="match_wise",
        innings_analyzed=n,
        mean_runs=round(mean_runs, 2),
        std_dev_runs=round(std_dev, 2),
        coefficient_of_variation=round(cv, 3),
        iqr_runs=round(iqr, 2),
        consistency_score=round(consistency_score, 2),
        consistency_tier=_tier_from_score(consistency_score),
        trend=_trend_from_slope(slope),
        trend_slope=round(slope, 3),
        early_avg_runs=round(early_avg, 2),
        recent_avg_runs=round(recent_avg, 2),
        twenty_plus_pct=round(twenty_plus_pct, 2),
        single_digit_pct=round(single_digit_pct, 2),
        formula_summary=FORMULA_SUMMARY,
        rolling_series=rolling_series,
    )


def analyze_all_players_consistency(
    match_logs: pd.DataFrame, min_innings: int = 10
) -> List[ConsistencyResult]:
    """Compute consistency metrics for all eligible players in the match log dataset."""
    if match_logs is None or match_logs.empty:
        return []

    counts = match_logs.groupby("player")["match_id"].count()
    eligible = counts[counts >= min_innings].index.tolist()

    results: List[ConsistencyResult] = []
    for player in eligible:
        logs = match_logs[match_logs["player"] == player]
        res = analyze_player_consistency(player, logs, max_series_points=25)
        if res is not None:
            results.append(res)

    results.sort(key=lambda r: r.consistency_score, reverse=True)
    return results
