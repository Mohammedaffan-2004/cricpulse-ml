import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
PROJECT_ROOT = BASE_DIR.parent

DATASET_DIR = PROJECT_ROOT / "dataset"
RAW_DATA_DIR = DATASET_DIR / "raw"
PROCESSED_DATA_DIR = DATASET_DIR / "processed"
MODELS_DIR = BASE_DIR / "models"
UPLOADS_DIR = BASE_DIR / "uploads"

DEFAULT_PLAYER_STATS_CSV = PROCESSED_DATA_DIR / "ipl_batting_stats.csv"
DEFAULT_MATCH_LOGS_CSV = PROCESSED_DATA_DIR / "ipl_match_batting_logs.csv"
MODEL_ARTIFACT_PATH = MODELS_DIR / "kmeans_classifier.joblib"

for _d in (PROCESSED_DATA_DIR, MODELS_DIR, UPLOADS_DIR):
    _d.mkdir(parents=True, exist_ok=True)

_default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
_env_origins = [
    o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
]
ALLOWED_ORIGINS = _default_origins + _env_origins

REQUIRED_AGGREGATE_COLUMNS = [
    "player",
    "matches",
    "runs",
    "balls_faced",
]

OPTIONAL_AGGREGATE_COLUMNS = [
    "innings",
    "dismissals",
    "not_outs",
    "fours",
    "sixes",
    "highest_score",
    "fifties",
    "hundreds",
    "ducks",
    "batting_average",
    "strike_rate",
    "boundary_pct",
    "dot_ball_pct",
    "primary_team",
    "seasons_played",
]

MATCH_LOG_COLUMNS = [
    "match_id",
    "date",
    "season",
    "player",
    "runs",
    "balls_faced",
    "fours",
    "sixes",
    "dismissed",
]
