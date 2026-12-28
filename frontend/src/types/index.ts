export interface HealthResponse {
  status: string
  service: string
  version: string
  dataset_loaded: boolean
  dataset_name: string
  has_match_logs: boolean
  total_players: number
  total_matches: number
}

export interface DatasetValidationReport {
  filename: string
  is_valid: boolean
  dataset_type: 'match_wise' | 'aggregate' | 'invalid'
  row_count: number
  column_count: number
  columns: string[]
  missing_required_columns: string[]
  missing_values: Record<string, number>
  total_missing_cells: number
  duplicate_rows: number
  warnings: string[]
  errors: string[]
  preview: Record<string, unknown>[]
}

export interface DatasetInfoResponse {
  dataset_name: string
  dataset_type: string
  source: string
  total_players: number
  total_matches: number
  total_match_records: number
  seasons: string[]
  columns: string[]
  has_match_logs: boolean
  last_updated: string
}

export interface TopPerformer {
  player: string
  value: number
  secondary_label: string
  secondary_value: number
  matches: number
}

export interface DashboardSummary {
  dataset_name: string
  dataset_type: string
  has_match_logs: boolean
  total_players: number
  total_matches: number
  total_runs: number
  total_fours: number
  total_sixes: number
  average_strike_rate: number
  highest_run_scorer: TopPerformer | null
  best_batting_average: TopPerformer | null
  best_strike_rate: TopPerformer | null
  top_run_scorers: {
    player: string
    runs: number
    batting_average: number
    strike_rate: number
    innings: number
  }[]
  season_runs_trend: {
    season: string
    runs: number
    matches: number
    strike_rate: number
  }[]
  strike_rate_distribution: {
    range: string
    players: number
  }[]
  cluster_distribution: {
    cluster_id: number
    label: string
    count: number
    avg_strike_rate: number
    avg_batting_average: number
  }[]
  ml_trained: boolean
}

export interface PlayerSummary {
  player: string
  primary_team: string
  matches: number
  innings: number
  runs: number
  balls_faced: number
  dismissals: number
  not_outs: number
  batting_average: number
  strike_rate: number
  highest_score: number
  fours: number
  sixes: number
  fifties: number
  hundreds: number
  ducks: number
  boundary_pct: number
  dot_ball_pct: number
  seasons_played: number
  cluster_id: number | null
  cluster_label: string | null
  consistency_score: number | null
  trend: string | null
}

export interface PlayerListResponse {
  total: number
  players: PlayerSummary[]
}

export interface MatchLogEntry {
  match_id: string
  date: string
  season: string
  opponent: string
  runs: number
  balls_faced: number
  strike_rate: number
  fours: number
  sixes: number
  dismissed: number
  rolling_avg_5: number | null
}

export interface SeasonStatEntry {
  season: string
  matches: number
  runs: number
  balls_faced: number
  batting_average: number
  strike_rate: number
  fours: number
  sixes: number
  fifties: number
}

export interface ConsistencyResult {
  player: string
  data_granularity: string
  innings_analyzed: number
  mean_runs: number
  std_dev_runs: number
  coefficient_of_variation: number
  iqr_runs: number
  consistency_score: number
  consistency_tier: 'Elite' | 'High' | 'Moderate' | 'Volatile' | string
  trend: 'Improving' | 'Declining' | 'Stable' | string
  trend_slope: number
  early_avg_runs: number
  recent_avg_runs: number
  twenty_plus_pct: number
  single_digit_pct: number
  formula_summary: string
  rolling_series: {
    index: number
    date: string
    season: string
    runs: number
    rolling_avg: number
    trend_line: number
    strike_rate: number
  }[]
}

export interface PlayerDetailResponse {
  stats: PlayerSummary
  season_breakdown: SeasonStatEntry[]
  recent_matches: MatchLogEntry[]
  consistency: ConsistencyResult | null
}

export interface CompareResponse {
  players: PlayerSummary[]
  consistency: ConsistencyResult[]
  radar_metrics: Record<string, string | number>[]
  season_comparison: Record<string, string | number>[]
}

export interface ClusterSummaryItem {
  cluster_id: number
  label: string
  description: string
  count: number
  avg_runs: number
  avg_batting_average: number
  avg_strike_rate: number
  avg_boundary_pct: number
  sample_players: string[]
}

export interface MLTrainingResponse {
  n_clusters: number
  min_innings: number
  total_clustered_players: number
  features_used: string[]
  silhouette_score: number | null
  inertia: number
  elbow_data: {
    k: number
    inertia: number
    silhouette: number
  }[]
  cluster_summaries: ClusterSummaryItem[]
  players: {
    player: string
    primary_team: string
    innings: number
    runs: number
    batting_average: number
    strike_rate: number
    boundary_pct: number
    dot_ball_pct: number
    cluster_id: number
    cluster_label: string
  }[]
  trained_at: string
}

export type PageKey =
  | 'dashboard'
  | 'dataset'
  | 'players'
  | 'compare'
  | 'ml'
  | 'consistency'
  | 'reports'
