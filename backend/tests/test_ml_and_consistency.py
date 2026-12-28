import pandas as pd
import pytest

from app.ml.clustering import train_kmeans_model
from app.ml.consistency import analyze_player_consistency


def test_consistency_scores_and_trends():
    # Improving steady batter
    improving_logs = pd.DataFrame(
        {
            "match_id": [f"m{i}" for i in range(10)],
            "date": [f"2023-04-{i+1:02d}" for i in range(10)],
            "season": ["2023"] * 10,
            "player": ["Steady Improver"] * 10,
            "runs": [25, 28, 30, 32, 35, 38, 40, 42, 45, 48],
            "balls_faced": [22, 24, 25, 26, 28, 30, 31, 32, 34, 36],
        }
    )
    # Volatile erratic batter
    volatile_logs = pd.DataFrame(
        {
            "match_id": [f"v{i}" for i in range(10)],
            "date": [f"2023-04-{i+1:02d}" for i in range(10)],
            "season": ["2023"] * 10,
            "player": ["Volatile Batter"] * 10,
            "runs": [0, 95, 2, 0, 88, 1, 0, 75, 3, 2],
            "balls_faced": [2, 45, 4, 1, 42, 3, 2, 38, 5, 4],
        }
    )

    res_steady = analyze_player_consistency("Steady Improver", improving_logs)
    res_vol = analyze_player_consistency("Volatile Batter", volatile_logs)

    assert res_steady is not None and res_vol is not None
    assert res_steady.consistency_score > res_vol.consistency_score
    assert res_steady.coefficient_of_variation < res_vol.coefficient_of_variation
    assert res_steady.trend == "Improving"
    assert res_steady.trend_slope > 0


def test_consistency_declining_trend():
    logs = pd.DataFrame(
        {
            "match_id": [f"d{i}" for i in range(8)],
            "date": [f"2023-05-{i+1:02d}" for i in range(8)],
            "season": ["2023"] * 8,
            "player": ["Declining Player"] * 8,
            "runs": [65, 58, 50, 44, 32, 25, 18, 10],
            "balls_faced": [40, 38, 35, 32, 25, 22, 18, 12],
        }
    )
    res = analyze_player_consistency("Declining Player", logs)
    assert res is not None
    assert res.trend == "Declining"
    assert res.trend_slope < 0


def test_kmeans_clustering_pipeline(tmp_path):
    players = pd.DataFrame(
        {
            "player": [f"P{i}" for i in range(20)],
            "primary_team": ["Team X"] * 20,
            "innings": [25] * 20,
            "runs": [100 + i * 45 for i in range(20)],
            "batting_average": [14 + (i % 5) * 8 for i in range(20)],
            "strike_rate": [105 + (i % 4) * 20 for i in range(20)],
            "boundary_pct": [35 + (i % 4) * 12 for i in range(20)],
            "dot_ball_pct": [45 - (i % 4) * 6 for i in range(20)],
            "runs_per_innings": [12 + i * 1.5 for i in range(20)],
        }
    )

    model_file = tmp_path / "test_kmeans.joblib"
    result = train_kmeans_model(
        players,
        n_clusters=3,
        min_innings=10,
        features=["batting_average", "strike_rate", "boundary_pct", "dot_ball_pct"],
        save_path=model_file,
    )
    assert result.n_clusters == 3
    assert result.total_clustered_players == 20
    assert len(result.cluster_summaries) == 3
    assert result.silhouette_score is not None
    assert -1.0 <= result.silhouette_score <= 1.0
    assert model_file.exists()


def test_kmeans_insufficient_players_raises():
    small_df = pd.DataFrame(
        {
            "player": ["A", "B"],
            "innings": [12, 14],
            "runs": [200, 250],
            "batting_average": [20.0, 25.0],
            "strike_rate": [120.0, 130.0],
            "boundary_pct": [45.0, 50.0],
            "dot_ball_pct": [35.0, 32.0],
        }
    )
    with pytest.raises(ValueError):
        train_kmeans_model(small_df, n_clusters=4, min_innings=10)
