"""K-Means Clustering ML pipeline with StandardScaler & Silhouette evaluation."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

from app.core.config import MODEL_ARTIFACT_PATH
from app.schemas.models import ClusterSummaryItem, MLTrainingResponse

AVAILABLE_FEATURES = [
    "batting_average",
    "strike_rate",
    "boundary_pct",
    "dot_ball_pct",
    "runs_per_innings",
    "runs",
    "innings",
]


def _assign_role_labels(cluster_profiles: pd.DataFrame) -> Dict[int, Tuple[str, str]]:
    """Assign meaningful data-driven statistical role labels based on cluster centroids."""
    labels: Dict[int, Tuple[str, str]] = {}
    if cluster_profiles.empty:
        return labels

    # Rank clusters by composite batting dominance (avg + normalized SR)
    df = cluster_profiles.copy()
    sr_range = max(df["strike_rate"].max() - df["strike_rate"].min(), 1.0)
    avg_range = max(df["batting_average"].max() - df["batting_average"].min(), 1.0)
    df["sr_norm"] = (df["strike_rate"] - df["strike_rate"].min()) / sr_range
    df["avg_norm"] = (df["batting_average"] - df["batting_average"].min()) / avg_range

    used_names = set()
    # Sort descending by composite impact
    df = df.sort_values(by=["avg_norm", "sr_norm"], ascending=False)

    for _, row in df.iterrows():
        cid = int(row["cluster_id"])
        sr_n = float(row["sr_norm"])
        avg_n = float(row["avg_norm"])
        bnd = float(row["boundary_pct"])

        if avg_n >= 0.65 and sr_n >= 0.55 and "Elite Match-Winners" not in used_names:
            name = "Elite Match-Winners"
            desc = "High batting average combined with strong scoring tempo and boundary ability."
        elif sr_n >= 0.65 and "Explosive Finishers" not in used_names:
            name = "Explosive Finishers"
            desc = "Aggressive strike rate and high boundary percentage built for rapid scoring."
        elif avg_n >= 0.55 and "Consistent Anchors" not in used_names:
            name = "Consistent Anchors"
            desc = "Dependable run-accumulators who prioritize wicket preservation and steady averages."
        elif bnd >= df["boundary_pct"].median() and "Aggressive Hitters" not in used_names:
            name = "Aggressive Hitters"
            desc = "Boundary-focused batters with moderate averages and brisk scoring rates."
        elif avg_n <= 0.30 and sr_n <= 0.35 and "Lower-Order / Developing" not in used_names:
            name = "Lower-Order / Developing"
            desc = "Lower run volume or early-career T20 batters with lower batting average and strike rate."
        else:
            candidates = [
                ("Balanced Contributors", "Well-rounded batters offering steady support across match phases."),
                ("Support Batters", "Role players contributing situational runs at moderate strike rates."),
                ("Utility / Emerging", "Versatile or emerging profiles outside the primary scoring tiers."),
                ("Developing Prospects", "Players with evolving T20 batting output."),
            ]
            name, desc = next(
                ((n, d) for n, d in candidates if n not in used_names),
                (f"Performance Group {cid + 1}", "Statistically similar batting profile group."),
            )
        used_names.add(name)
        labels[cid] = (name, desc)

    return labels


def train_kmeans_model(
    players_df: pd.DataFrame,
    n_clusters: int = 4,
    min_innings: int = 10,
    features: Optional[List[str]] = None,
    save_path: Path = MODEL_ARTIFACT_PATH,
) -> MLTrainingResponse:
    """Train K-Means clustering with StandardScaler on eligible players."""
    selected_features = [f for f in (features or []) if f in AVAILABLE_FEATURES and f in players_df.columns]
    if len(selected_features) < 2:
        selected_features = [
            f for f in ["batting_average", "strike_rate", "boundary_pct", "dot_ball_pct", "runs_per_innings"]
            if f in players_df.columns
        ]

    eligible = players_df[players_df["innings"] >= min_innings].copy()
    if len(eligible) < max(n_clusters + 1, 3):
        raise ValueError(
            f"Not enough players ({len(eligible)}) with at least {min_innings} innings to form {n_clusters} clusters."
        )

    X_raw = eligible[selected_features].apply(pd.to_numeric, errors="coerce").fillna(0.0).to_numpy()

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_raw)

    # Elbow curve (k = 2..min(8, n-1))
    max_k = min(8, len(eligible) - 1)
    elbow_data: List[Dict[str, Any]] = []
    for k in range(2, max_k + 1):
        km_tmp = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels_tmp = km_tmp.fit_predict(X_scaled)
        sil_tmp = float(silhouette_score(X_scaled, labels_tmp)) if len(set(labels_tmp)) > 1 else 0.0
        elbow_data.append(
            {
                "k": k,
                "inertia": round(float(km_tmp.inertia_), 2),
                "silhouette": round(sil_tmp, 4),
            }
        )

    # Final model
    kmeans = KMeans(n_clusters=n_clusters, random_state=42, n_init=10)
    cluster_ids = kmeans.fit_predict(X_scaled)
    eligible["cluster_id"] = cluster_ids.astype(int)

    sil_score: Optional[float] = None
    if len(set(cluster_ids)) > 1 and len(set(cluster_ids)) < len(eligible):
        sil_score = round(float(silhouette_score(X_scaled, cluster_ids)), 4)

    # Cluster profiles for intelligent labeling
    profile_rows = []
    for cid in sorted(eligible["cluster_id"].unique()):
        grp = eligible[eligible["cluster_id"] == cid]
        profile_rows.append(
            {
                "cluster_id": int(cid),
                "count": int(len(grp)),
                "runs": float(grp["runs"].mean()),
                "batting_average": float(grp["batting_average"].mean()),
                "strike_rate": float(grp["strike_rate"].mean()),
                "boundary_pct": float(grp["boundary_pct"].mean()) if "boundary_pct" in grp.columns else 0.0,
            }
        )
    profile_df = pd.DataFrame(profile_rows)
    role_map = _assign_role_labels(profile_df)

    eligible["cluster_label"] = eligible["cluster_id"].map(lambda c: role_map[int(c)][0])

    # Build summaries
    cluster_summaries: List[ClusterSummaryItem] = []
    for _, row in profile_df.iterrows():
        cid = int(row["cluster_id"])
        grp = eligible[eligible["cluster_id"] == cid].sort_values(by="runs", ascending=False)
        label, desc = role_map[cid]
        cluster_summaries.append(
            ClusterSummaryItem(
                cluster_id=cid,
                label=label,
                description=desc,
                count=int(row["count"]),
                avg_runs=round(float(row["runs"]), 1),
                avg_batting_average=round(float(row["batting_average"]), 2),
                avg_strike_rate=round(float(row["strike_rate"]), 2),
                avg_boundary_pct=round(float(row["boundary_pct"]), 2),
                sample_players=grp["player"].head(5).tolist(),
            )
        )

    # Persist model bundle with joblib
    trained_at = datetime.now(timezone.utc).isoformat()
    player_records = []
    for _, r in eligible.sort_values(by="runs", ascending=False).iterrows():
        player_records.append(
            {
                "player": str(r["player"]),
                "primary_team": str(r.get("primary_team", "Unknown")),
                "innings": int(r["innings"]),
                "runs": int(r["runs"]),
                "batting_average": round(float(r["batting_average"]), 2),
                "strike_rate": round(float(r["strike_rate"]), 2),
                "boundary_pct": round(float(r.get("boundary_pct", 0.0)), 2),
                "dot_ball_pct": round(float(r.get("dot_ball_pct", 0.0)), 2),
                "cluster_id": int(r["cluster_id"]),
                "cluster_label": str(r["cluster_label"]),
            }
        )

    response = MLTrainingResponse(
        n_clusters=n_clusters,
        min_innings=min_innings,
        total_clustered_players=int(len(eligible)),
        features_used=selected_features,
        silhouette_score=sil_score,
        inertia=round(float(kmeans.inertia_), 2),
        elbow_data=elbow_data,
        cluster_summaries=cluster_summaries,
        players=player_records,
        trained_at=trained_at,
    )

    bundle = {
        "scaler": scaler,
        "kmeans": kmeans,
        "features": selected_features,
        "role_map": role_map,
        "response": response.model_dump(),
    }
    save_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, save_path)

    return response


def load_saved_model(path: Path = MODEL_ARTIFACT_PATH) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        return joblib.load(path)
    except Exception:
        return None
