"""REST API endpoints for CricPulse ML."""

from __future__ import annotations

import io
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse

from app.core.config import UPLOADS_DIR
from app.preprocessing.validator import (
    aggregate_from_match_logs,
    clean_aggregate_stats,
    validate_csv_bytes,
)
from app.schemas.models import (
    CompareRequest,
    CompareResponse,
    ConsistencyResult,
    DashboardSummary,
    DatasetInfoResponse,
    DatasetValidationReport,
    HealthResponse,
    MatchLogEntry,
    MLTrainingResponse,
    PlayerDetailResponse,
    PlayerListResponse,
    PlayerSummary,
    SeasonStatEntry,
    TopPerformer,
    TrainMLRequest,
)
from app.services.data_store import store

router = APIRouter(prefix="/api")


def _row_to_player_summary(row: pd.Series) -> PlayerSummary:
    name = str(row["player"])
    cid, clabel = store.cluster_lookup.get(name, (None, None))
    cons = store.consistency_cache.get(name)
    return PlayerSummary(
        player=name,
        primary_team=str(row.get("primary_team", "Unknown")),
        matches=int(row.get("matches", 0)),
        innings=int(row.get("innings", 0)),
        runs=int(row.get("runs", 0)),
        balls_faced=int(row.get("balls_faced", 0)),
        dismissals=int(row.get("dismissals", 0)),
        not_outs=int(row.get("not_outs", 0)),
        batting_average=round(float(row.get("batting_average", 0.0)), 2),
        strike_rate=round(float(row.get("strike_rate", 0.0)), 2),
        highest_score=int(row.get("highest_score", 0)),
        fours=int(row.get("fours", 0)),
        sixes=int(row.get("sixes", 0)),
        fifties=int(row.get("fifties", 0)),
        hundreds=int(row.get("hundreds", 0)),
        ducks=int(row.get("ducks", 0)),
        boundary_pct=round(float(row.get("boundary_pct", 0.0)), 2),
        dot_ball_pct=round(float(row.get("dot_ball_pct", 0.0)), 2),
        seasons_played=int(row.get("seasons_played", 0)),
        cluster_id=cid,
        cluster_label=clabel,
        consistency_score=cons.consistency_score if cons else None,
        trend=cons.trend if cons else None,
    )


def _ensure_loaded() -> None:
    if not store.is_loaded:
        raise HTTPException(
            status_code=404,
            detail="No dataset is loaded yet. Upload a valid cricket CSV dataset or build the default Cricsheet dataset.",
        )


@router.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    return HealthResponse(
        dataset_loaded=store.is_loaded,
        dataset_name=store.dataset_name,
        has_match_logs=store.has_match_logs,
        total_players=int(len(store.players_df)) if store.is_loaded else 0,
        total_matches=store.total_matches,
    )


@router.get("/dataset/info", response_model=DatasetInfoResponse, tags=["Dataset"])
def dataset_info() -> DatasetInfoResponse:
    _ensure_loaded()
    seasons: List[str] = []
    total_match_records = 0
    if store.has_match_logs and store.match_logs_df is not None:
        seasons = sorted(store.match_logs_df["season"].dropna().astype(str).unique().tolist())
        total_match_records = int(len(store.match_logs_df))
    return DatasetInfoResponse(
        dataset_name=store.dataset_name,
        dataset_type=store.dataset_type,
        source=store.source,
        total_players=int(len(store.players_df)),
        total_matches=store.total_matches,
        total_match_records=total_match_records,
        seasons=seasons,
        columns=[str(c) for c in store.players_df.columns],
        has_match_logs=store.has_match_logs,
        last_updated=store.last_updated,
    )


@router.post("/dataset/validate", response_model=DatasetValidationReport, tags=["Dataset"])
async def validate_dataset(file: UploadFile = File(...)) -> DatasetValidationReport:
    content = await file.read()
    report, _ = validate_csv_bytes(content, file.filename or "upload.csv")
    return report


@router.post("/dataset/upload", response_model=DatasetValidationReport, tags=["Dataset"])
async def upload_dataset(file: UploadFile = File(...)) -> DatasetValidationReport:
    filename = file.filename or "upload.csv"
    content = await file.read()
    report, df = validate_csv_bytes(content, filename)
    if not report.is_valid or df is None:
        return report

    # Save raw uploaded copy for reproducibility
    safe_name = filename.replace("/", "_").replace("\\", "_")
    (UPLOADS_DIR / safe_name).write_bytes(content)

    if report.dataset_type == "match_wise":
        agg_df, clean_logs = aggregate_from_match_logs(df)
        store.load_uploaded_dataset(
            dataset_name=filename,
            dataset_type="match_wise",
            players_df=agg_df,
            match_logs_df=clean_logs,
        )
    else:
        agg_df = clean_aggregate_stats(df)
        store.load_uploaded_dataset(
            dataset_name=filename,
            dataset_type="aggregate",
            players_df=agg_df,
            match_logs_df=None,
        )

    return report


@router.post("/dataset/reset", response_model=HealthResponse, tags=["Dataset"])
def reset_to_default_dataset() -> HealthResponse:
    ok = store.load_default_dataset()
    if not ok:
        raise HTTPException(
            status_code=404,
            detail="Default Cricsheet processed dataset not found on disk.",
        )
    return health_check()


@router.get("/dashboard/summary", response_model=DashboardSummary, tags=["Dashboard"])
def dashboard_summary(min_innings: int = Query(default=10, ge=1, le=100)) -> DashboardSummary:
    _ensure_loaded()
    df = store.players_df.copy()

    eligible = df[df["innings"] >= min_innings]
    if eligible.empty:
        eligible = df

    top_runs_row = df.sort_values(by="runs", ascending=False).iloc[0]
    top_avg_row = eligible.sort_values(by="batting_average", ascending=False).iloc[0]
    top_sr_row = eligible.sort_values(by="strike_rate", ascending=False).iloc[0]

    top_run_scorers = [
        {
            "player": str(r["player"]),
            "runs": int(r["runs"]),
            "batting_average": round(float(r["batting_average"]), 2),
            "strike_rate": round(float(r["strike_rate"]), 2),
            "innings": int(r["innings"]),
        }
        for _, r in df.sort_values(by="runs", ascending=False).head(10).iterrows()
    ]

    # Season runs trend (only genuine if match-wise logs exist)
    season_trend: List[Dict[str, Any]] = []
    if store.has_match_logs and store.match_logs_df is not None:
        ml_df = store.match_logs_df
        s_grp = ml_df.groupby("season", as_index=False).agg(
            runs=("runs", "sum"),
            matches=("match_id", "nunique"),
            balls=("balls_faced", "sum"),
        )
        s_grp["strike_rate"] = np.where(
            s_grp["balls"] > 0, (s_grp["runs"] / s_grp["balls"] * 100.0).round(2), 0.0
        )
        s_grp = s_grp.sort_values(by="season")
        season_trend = [
            {
                "season": str(r["season"]),
                "runs": int(r["runs"]),
                "matches": int(r["matches"]),
                "strike_rate": float(r["strike_rate"]),
            }
            for _, r in s_grp.iterrows()
        ]

    # Strike rate distribution histogram (eligible players)
    bins = [0, 90, 110, 125, 140, 155, 300]
    labels = ["<90", "90-110", "110-125", "125-140", "140-155", "155+"]
    sr_counts = pd.cut(eligible["strike_rate"], bins=bins, labels=labels, right=False).value_counts().reindex(labels, fill_value=0)
    sr_dist = [{"range": str(k), "players": int(v)} for k, v in sr_counts.items()]

    # Cluster distribution
    cluster_dist: List[Dict[str, Any]] = []
    if store.ml_result:
        cluster_dist = [
            {
                "cluster_id": c.cluster_id,
                "label": c.label,
                "count": c.count,
                "avg_strike_rate": c.avg_strike_rate,
                "avg_batting_average": c.avg_batting_average,
            }
            for c in store.ml_result.cluster_summaries
        ]

    return DashboardSummary(
        dataset_name=store.dataset_name,
        dataset_type=store.dataset_type,
        has_match_logs=store.has_match_logs,
        total_players=int(len(df)),
        total_matches=store.total_matches,
        total_runs=int(df["runs"].sum()),
        total_fours=int(df["fours"].sum()),
        total_sixes=int(df["sixes"].sum()),
        average_strike_rate=round(float(eligible["strike_rate"].mean()), 2),
        highest_run_scorer=TopPerformer(
            player=str(top_runs_row["player"]),
            value=float(top_runs_row["runs"]),
            secondary_label="Avg",
            secondary_value=round(float(top_runs_row["batting_average"]), 2),
            matches=int(top_runs_row["matches"]),
        ),
        best_batting_average=TopPerformer(
            player=str(top_avg_row["player"]),
            value=round(float(top_avg_row["batting_average"]), 2),
            secondary_label="Runs",
            secondary_value=float(top_avg_row["runs"]),
            matches=int(top_avg_row["matches"]),
        ),
        best_strike_rate=TopPerformer(
            player=str(top_sr_row["player"]),
            value=round(float(top_sr_row["strike_rate"]), 2),
            secondary_label="Runs",
            secondary_value=float(top_sr_row["runs"]),
            matches=int(top_sr_row["matches"]),
        ),
        top_run_scorers=top_run_scorers,
        season_runs_trend=season_trend,
        strike_rate_distribution=sr_dist,
        cluster_distribution=cluster_dist,
        ml_trained=store.ml_result is not None,
    )


@router.get("/players", response_model=PlayerListResponse, tags=["Players"])
def list_players(
    search: str = Query(default=""),
    min_innings: int = Query(default=1, ge=1),
    sort_by: str = Query(default="runs"),
    order: str = Query(default="desc"),
    limit: int = Query(default=50, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
) -> PlayerListResponse:
    _ensure_loaded()
    df = store.players_df.copy()

    if min_innings > 1:
        df = df[df["innings"] >= min_innings]
    if search.strip():
        q = search.strip().lower()
        df = df[
            df["player"].astype(str).str.lower().str.contains(q, na=False)
            | df["primary_team"].astype(str).str.lower().str.contains(q, na=False)
        ]

    allowed_sort = {
        "runs",
        "batting_average",
        "strike_rate",
        "matches",
        "innings",
        "highest_score",
        "fours",
        "sixes",
        "boundary_pct",
    }
    sort_col = sort_by if sort_by in allowed_sort else "runs"
    ascending = order.lower() == "asc"
    df = df.sort_values(by=sort_col, ascending=ascending)

    total = int(len(df))
    page = df.iloc[offset : offset + limit]
    players = [_row_to_player_summary(r) for _, r in page.iterrows()]
    return PlayerListResponse(total=total, players=players)


@router.get("/players/{player_name}", response_model=PlayerDetailResponse, tags=["Players"])
def get_player_detail(player_name: str) -> PlayerDetailResponse:
    _ensure_loaded()
    df = store.players_df
    match = df[df["player"].astype(str).str.lower() == player_name.strip().lower()]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Player '{player_name}' not found.")

    row = match.iloc[0]
    canonical_name = str(row["player"])
    summary = _row_to_player_summary(row)

    season_breakdown: List[SeasonStatEntry] = []
    recent_matches: List[MatchLogEntry] = []
    consistency: Optional[ConsistencyResult] = None

    if store.has_match_logs and store.match_logs_df is not None:
        logs = store.match_logs_df[store.match_logs_df["player"] == canonical_name].copy()
        logs = logs.sort_values(by=["date", "match_id"]).reset_index(drop=True)

        if not logs.empty:
            s_grp = logs.groupby("season", as_index=False).agg(
                matches=("match_id", "nunique"),
                runs=("runs", "sum"),
                balls_faced=("balls_faced", "sum"),
                dismissals=("dismissed", "sum"),
                fours=("fours", "sum"),
                sixes=("sixes", "sum"),
                fifties=("runs", lambda x: int(((x >= 50) & (x < 100)).sum())),
            )
            s_grp = s_grp.sort_values(by="season")
            for _, sr_row in s_grp.iterrows():
                dis = int(sr_row["dismissals"])
                bf = int(sr_row["balls_faced"])
                runs = int(sr_row["runs"])
                season_breakdown.append(
                    SeasonStatEntry(
                        season=str(sr_row["season"]),
                        matches=int(sr_row["matches"]),
                        runs=runs,
                        balls_faced=bf,
                        batting_average=round(runs / dis, 2) if dis > 0 else float(runs),
                        strike_rate=round(runs / bf * 100.0, 2) if bf > 0 else 0.0,
                        fours=int(sr_row["fours"]),
                        sixes=int(sr_row["sixes"]),
                        fifties=int(sr_row["fifties"]),
                    )
                )

            logs["rolling_avg_5"] = logs["runs"].rolling(window=5, min_periods=1).mean().round(2)
            for _, lr in logs.tail(25).iloc[::-1].iterrows():
                bf = int(lr["balls_faced"])
                runs = int(lr["runs"])
                recent_matches.append(
                    MatchLogEntry(
                        match_id=str(lr["match_id"]),
                        date=str(lr["date"]),
                        season=str(lr["season"]),
                        opponent=str(lr.get("opponent", "Unknown")),
                        runs=runs,
                        balls_faced=bf,
                        strike_rate=round(runs / bf * 100.0, 2) if bf > 0 else 0.0,
                        fours=int(lr["fours"]),
                        sixes=int(lr["sixes"]),
                        dismissed=int(lr["dismissed"]),
                        rolling_avg_5=float(lr["rolling_avg_5"]),
                    )
                )

            consistency = store.get_player_consistency(canonical_name)

    return PlayerDetailResponse(
        stats=summary,
        season_breakdown=season_breakdown,
        recent_matches=recent_matches,
        consistency=consistency,
    )


@router.post("/compare", response_model=CompareResponse, tags=["Comparison"])
def compare_players(payload: CompareRequest) -> CompareResponse:
    _ensure_loaded()
    selected: List[PlayerSummary] = []
    consistency_list: List[ConsistencyResult] = []
    season_map: Dict[str, Dict[str, Any]] = {}

    for req_name in payload.players:
        match = store.players_df[
            store.players_df["player"].astype(str).str.lower() == req_name.strip().lower()
        ]
        if match.empty:
            raise HTTPException(status_code=404, detail=f"Player '{req_name}' not found.")
        row = match.iloc[0]
        summary = _row_to_player_summary(row)
        selected.append(summary)

        if store.has_match_logs and store.match_logs_df is not None:
            cons = store.get_player_consistency(summary.player)
            if cons:
                consistency_list.append(cons)

            logs = store.match_logs_df[store.match_logs_df["player"] == summary.player]
            for season, grp in logs.groupby("season"):
                s = str(season)
                season_map.setdefault(s, {"season": s})
                season_map[s][summary.player] = int(grp["runs"].sum())

    # Normalized radar metrics (0-100 scale relative to selected group / T20 benchmarks)
    radar_defs = [
        ("Batting Avg", "batting_average", 50.0),
        ("Strike Rate", "strike_rate", 180.0),
        ("Boundary %", "boundary_pct", 80.0),
        ("Run Volume", "runs", max(p.runs for p in selected) or 1.0),
        ("Consistency", "consistency_score", 100.0),
    ]
    radar_metrics: List[Dict[str, Any]] = []
    for label, field, max_val in radar_defs:
        entry: Dict[str, Any] = {"metric": label}
        for p in selected:
            raw = getattr(p, field, 0.0)
            val = float(raw) if raw is not None else 0.0
            entry[p.player] = round(min(100.0, (val / max_val) * 100.0), 1) if max_val > 0 else 0.0
        radar_metrics.append(entry)

    season_comparison = [season_map[k] for k in sorted(season_map.keys())]
    return CompareResponse(
        players=selected,
        consistency=consistency_list,
        radar_metrics=radar_metrics,
        season_comparison=season_comparison,
    )


@router.post("/ml/train", response_model=MLTrainingResponse, tags=["Machine Learning"])
def train_ml_endpoint(payload: TrainMLRequest) -> MLTrainingResponse:
    _ensure_loaded()
    try:
        return store.train_ml(
            n_clusters=payload.n_clusters,
            min_innings=payload.min_innings,
            features=payload.features,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/ml/results", response_model=MLTrainingResponse, tags=["Machine Learning"])
def get_ml_results() -> MLTrainingResponse:
    _ensure_loaded()
    if store.ml_result is None:
        raise HTTPException(
            status_code=404,
            detail="ML model has not been trained yet. Call POST /api/ml/train first.",
        )
    return store.ml_result


@router.get("/consistency", response_model=List[ConsistencyResult], tags=["Consistency"])
def list_consistency(
    min_innings: int = Query(default=15, ge=2, le=200),
    trend: str = Query(default="all"),
    limit: int = Query(default=50, ge=1, le=500),
) -> List[ConsistencyResult]:
    _ensure_loaded()
    if not store.has_match_logs:
        return []

    results = [
        r for r in store.consistency_cache.values() if r.innings_analyzed >= min_innings
    ]
    if trend.lower() in {"improving", "declining", "stable"}:
        results = [r for r in results if r.trend.lower() == trend.lower()]
    results.sort(key=lambda r: r.consistency_score, reverse=True)
    return results[:limit]


@router.get("/consistency/{player_name}", response_model=ConsistencyResult, tags=["Consistency"])
def get_player_consistency_endpoint(player_name: str) -> ConsistencyResult:
    _ensure_loaded()
    if not store.has_match_logs:
        raise HTTPException(
            status_code=400,
            detail="Match-wise Consistency Analysis requires match-level batting logs. The active dataset only contains aggregate statistics.",
        )
    match = store.players_df[
        store.players_df["player"].astype(str).str.lower() == player_name.strip().lower()
    ]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Player '{player_name}' not found.")
    canonical = str(match.iloc[0]["player"])
    res = store.get_player_consistency(canonical)
    if res is None:
        raise HTTPException(status_code=404, detail=f"No match logs available for '{player_name}'.")
    return res


def _df_to_csv_response(df: pd.DataFrame, filename: str) -> StreamingResponse:
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/reports/players.csv", tags=["Reports"])
def export_players_csv() -> StreamingResponse:
    _ensure_loaded()
    df = store.players_df.copy()
    df["cluster_label"] = df["player"].map(lambda p: store.cluster_lookup.get(p, (None, ""))[1])
    df["consistency_score"] = df["player"].map(
        lambda p: store.consistency_cache[p].consistency_score if p in store.consistency_cache else None
    )
    df["trend"] = df["player"].map(
        lambda p: store.consistency_cache[p].trend if p in store.consistency_cache else None
    )
    return _df_to_csv_response(df, "cricpulse_player_analysis.csv")


@router.get("/reports/classification.csv", tags=["Reports"])
def export_classification_csv() -> StreamingResponse:
    _ensure_loaded()
    if store.ml_result is None:
        raise HTTPException(status_code=404, detail="Train the ML model before exporting classifications.")
    df = pd.DataFrame(store.ml_result.players)
    return _df_to_csv_response(df, "cricpulse_ml_classification.csv")


@router.get("/reports/consistency.csv", tags=["Reports"])
def export_consistency_csv(min_innings: int = Query(default=10, ge=2)) -> StreamingResponse:
    _ensure_loaded()
    if not store.has_match_logs:
        raise HTTPException(status_code=400, detail="Match-wise dataset required for consistency report.")
    rows = [
        r.model_dump(exclude={"rolling_series"})
        for r in store.consistency_cache.values()
        if r.innings_analyzed >= min_innings
    ]
    df = pd.DataFrame(rows).sort_values(by="consistency_score", ascending=False)
    return _df_to_csv_response(df, "cricpulse_consistency_report.csv")


@router.post("/reports/comparison.csv", tags=["Reports"])
def export_comparison_csv(payload: CompareRequest) -> StreamingResponse:
    comp = compare_players(payload)
    rows = [p.model_dump() for p in comp.players]
    return _df_to_csv_response(pd.DataFrame(rows), "cricpulse_player_comparison.csv")
