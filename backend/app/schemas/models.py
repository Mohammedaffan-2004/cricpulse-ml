from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "CricPulse ML API"
    version: str = "1.0.0"
    dataset_loaded: bool
    dataset_name: str
    has_match_logs: bool
    total_players: int
    total_matches: int


class DatasetValidationReport(BaseModel):
    filename: str
    is_valid: bool
    dataset_type: str  # "match_wise" | "aggregate" | "invalid"
    row_count: int
    column_count: int
    columns: List[str]
    missing_required_columns: List[str]
    missing_values: Dict[str, int]
    total_missing_cells: int
    duplicate_rows: int
    warnings: List[str] = Field(default_factory=list)
    errors: List[str] = Field(default_factory=list)
    preview: List[Dict[str, Any]] = Field(default_factory=list)


class DatasetInfoResponse(BaseModel):
    dataset_name: str
    dataset_type: str
    source: str
    total_players: int
    total_matches: int
    total_match_records: int
    seasons: List[str]
    columns: List[str]
    has_match_logs: bool
    last_updated: str


class TopPerformer(BaseModel):
    player: str
    value: float
    secondary_label: str
    secondary_value: float
    matches: int


class DashboardSummary(BaseModel):
    dataset_name: str
    dataset_type: str
    has_match_logs: bool
    total_players: int
    total_matches: int
    total_runs: int
    total_fours: int
    total_sixes: int
    average_strike_rate: float
    highest_run_scorer: Optional[TopPerformer]
    best_batting_average: Optional[TopPerformer]
    best_strike_rate: Optional[TopPerformer]
    top_run_scorers: List[Dict[str, Any]]
    season_runs_trend: List[Dict[str, Any]]
    strike_rate_distribution: List[Dict[str, Any]]
    cluster_distribution: List[Dict[str, Any]]
    ml_trained: bool


class PlayerSummary(BaseModel):
    player: str
    primary_team: str = "Unknown"
    matches: int
    innings: int
    runs: int
    balls_faced: int
    dismissals: int
    not_outs: int
    batting_average: float
    strike_rate: float
    highest_score: int
    fours: int
    sixes: int
    fifties: int
    hundreds: int
    ducks: int
    boundary_pct: float
    dot_ball_pct: float
    seasons_played: int = 0
    cluster_id: Optional[int] = None
    cluster_label: Optional[str] = None
    consistency_score: Optional[float] = None
    trend: Optional[str] = None


class PlayerListResponse(BaseModel):
    total: int
    players: List[PlayerSummary]


class MatchLogEntry(BaseModel):
    match_id: str
    date: str
    season: str
    opponent: str = "Unknown"
    runs: int
    balls_faced: int
    strike_rate: float
    fours: int
    sixes: int
    dismissed: int
    rolling_avg_5: Optional[float] = None


class SeasonStatEntry(BaseModel):
    season: str
    matches: int
    runs: int
    balls_faced: int
    batting_average: float
    strike_rate: float
    fours: int
    sixes: int
    fifties: int


class ConsistencyResult(BaseModel):
    player: str
    data_granularity: str  # "match_wise" | "unavailable"
    innings_analyzed: int
    mean_runs: float
    std_dev_runs: float
    coefficient_of_variation: float
    iqr_runs: float
    consistency_score: float
    consistency_tier: str  # "Elite" | "High" | "Moderate" | "Volatile"
    trend: str  # "Improving" | "Declining" | "Stable"
    trend_slope: float
    early_avg_runs: float
    recent_avg_runs: float
    twenty_plus_pct: float
    single_digit_pct: float
    formula_summary: str
    rolling_series: List[Dict[str, Any]] = Field(default_factory=list)


class PlayerDetailResponse(BaseModel):
    stats: PlayerSummary
    season_breakdown: List[SeasonStatEntry]
    recent_matches: List[MatchLogEntry]
    consistency: Optional[ConsistencyResult] = None


class CompareRequest(BaseModel):
    players: List[str] = Field(..., min_length=2, max_length=6)


class CompareResponse(BaseModel):
    players: List[PlayerSummary]
    consistency: List[ConsistencyResult]
    radar_metrics: List[Dict[str, Any]]
    season_comparison: List[Dict[str, Any]]


class TrainMLRequest(BaseModel):
    n_clusters: int = Field(default=4, ge=2, le=8)
    min_innings: int = Field(default=10, ge=1, le=100)
    features: List[str] = Field(
        default_factory=lambda: [
            "batting_average",
            "strike_rate",
            "boundary_pct",
            "dot_ball_pct",
            "runs_per_innings",
        ]
    )


class ClusterSummaryItem(BaseModel):
    cluster_id: int
    label: str
    description: str
    count: int
    avg_runs: float
    avg_batting_average: float
    avg_strike_rate: float
    avg_boundary_pct: float
    sample_players: List[str]


class MLTrainingResponse(BaseModel):
    n_clusters: int
    min_innings: int
    total_clustered_players: int
    features_used: List[str]
    silhouette_score: Optional[float]
    inertia: float
    elbow_data: List[Dict[str, Any]]
    cluster_summaries: List[ClusterSummaryItem]
    players: List[Dict[str, Any]]
    trained_at: str
