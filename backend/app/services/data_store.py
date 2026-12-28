"""Central data store managing the active cricket dataset, ML results, and consistency cache."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Optional

import pandas as pd

from app.core.config import (
    DEFAULT_MATCH_LOGS_CSV,
    DEFAULT_PLAYER_STATS_CSV,
    MODEL_ARTIFACT_PATH,
)
from app.ml.clustering import load_saved_model, train_kmeans_model
from app.ml.consistency import analyze_all_players_consistency, analyze_player_consistency
from app.schemas.models import ConsistencyResult, MLTrainingResponse


class CricketDataStore:
    def __init__(self) -> None:
        self.dataset_name: str = "None"
        self.dataset_type: str = "none"  # "match_wise" | "aggregate" | "none"
        self.source: str = "none"
        self.last_updated: str = datetime.now(timezone.utc).isoformat()
        self.players_df: pd.DataFrame = pd.DataFrame()
        self.match_logs_df: Optional[pd.DataFrame] = None
        self.ml_result: Optional[MLTrainingResponse] = None
        self.cluster_lookup: Dict[str, tuple[int, str]] = {}
        self.consistency_cache: Dict[str, ConsistencyResult] = {}

    def load_default_dataset(self) -> bool:
        """Load the genuine processed Cricsheet IPL dataset if available."""
        if not DEFAULT_PLAYER_STATS_CSV.exists():
            return False

        self.players_df = pd.read_csv(DEFAULT_PLAYER_STATS_CSV)
        if DEFAULT_MATCH_LOGS_CSV.exists():
            self.match_logs_df = pd.read_csv(DEFAULT_MATCH_LOGS_CSV)
            self.match_logs_df["match_id"] = self.match_logs_df["match_id"].astype(str)
            self.match_logs_df["date"] = self.match_logs_df["date"].fillna("").astype(str)
            self.match_logs_df["season"] = self.match_logs_df["season"].fillna("Unknown").astype(str)
            self.dataset_type = "match_wise"
        else:
            self.match_logs_df = None
            self.dataset_type = "aggregate"

        self.dataset_name = "Cricsheet IPL T20 Batting Dataset (2008–Present)"
        self.source = "Cricsheet Official CSV2 (https://cricsheet.org)"
        self.last_updated = datetime.now(timezone.utc).isoformat()

        # Load saved ML model or train initial baseline K-Means
        saved = load_saved_model(MODEL_ARTIFACT_PATH)
        if saved and "response" in saved:
            try:
                self.ml_result = MLTrainingResponse(**saved["response"])
                self._rebuild_cluster_lookup()
            except Exception:
                self._auto_train_ml()
        else:
            self._auto_train_ml()

        self._rebuild_consistency_cache()
        return True

    def load_uploaded_dataset(
        self,
        dataset_name: str,
        dataset_type: str,
        players_df: pd.DataFrame,
        match_logs_df: Optional[pd.DataFrame] = None,
    ) -> None:
        self.dataset_name = dataset_name
        self.dataset_type = dataset_type
        self.source = "User CSV Upload"
        self.players_df = players_df.copy()
        self.match_logs_df = match_logs_df.copy() if match_logs_df is not None else None
        self.last_updated = datetime.now(timezone.utc).isoformat()
        self.ml_result = None
        self.cluster_lookup = {}
        self.consistency_cache = {}
        self._auto_train_ml()
        self._rebuild_consistency_cache()

    def _auto_train_ml(self) -> None:
        if self.players_df.empty:
            return
        try:
            min_inn = 10 if (self.players_df["innings"] >= 10).sum() >= 15 else 1
            n_clusters = 4 if len(self.players_df[self.players_df["innings"] >= min_inn]) >= 12 else 2
            self.ml_result = train_kmeans_model(
                self.players_df,
                n_clusters=n_clusters,
                min_innings=min_inn,
            )
            self._rebuild_cluster_lookup()
        except Exception:
            self.ml_result = None
            self.cluster_lookup = {}

    def train_ml(self, n_clusters: int, min_innings: int, features: List[str]) -> MLTrainingResponse:
        if self.players_df.empty:
            raise ValueError("No dataset is currently loaded.")
        self.ml_result = train_kmeans_model(
            self.players_df,
            n_clusters=n_clusters,
            min_innings=min_innings,
            features=features,
        )
        self._rebuild_cluster_lookup()
        return self.ml_result

    def _rebuild_cluster_lookup(self) -> None:
        self.cluster_lookup = {}
        if not self.ml_result:
            return
        for p in self.ml_result.players:
            self.cluster_lookup[p["player"]] = (int(p["cluster_id"]), str(p["cluster_label"]))

    def _rebuild_consistency_cache(self) -> None:
        self.consistency_cache = {}
        if self.match_logs_df is None or self.match_logs_df.empty:
            return
        results = analyze_all_players_consistency(self.match_logs_df, min_innings=1)
        for r in results:
            self.consistency_cache[r.player] = r

    def get_player_consistency(self, player_name: str) -> Optional[ConsistencyResult]:
        if self.match_logs_df is None or self.match_logs_df.empty:
            return None
        if player_name in self.consistency_cache:
            return self.consistency_cache[player_name]
        logs = self.match_logs_df[self.match_logs_df["player"] == player_name]
        if logs.empty:
            return None
        res = analyze_player_consistency(player_name, logs)
        if res is not None:
            self.consistency_cache[player_name] = res
        return res

    @property
    def is_loaded(self) -> bool:
        return not self.players_df.empty

    @property
    def has_match_logs(self) -> bool:
        return self.match_logs_df is not None and not self.match_logs_df.empty

    @property
    def total_matches(self) -> int:
        if self.has_match_logs and self.match_logs_df is not None:
            return int(self.match_logs_df["match_id"].nunique())
        if self.is_loaded and "matches" in self.players_df.columns:
            return int(self.players_df["matches"].max())
        return 0


store = CricketDataStore()
