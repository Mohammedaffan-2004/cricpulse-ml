import io
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.preprocessing.validator import (
    aggregate_from_match_logs,
    validate_csv_bytes,
)
from app.services.data_store import store


SAMPLE_MATCH_CSV = """match_id,date,season,player,team,opponent,runs,balls_faced,fours,sixes,dot_balls,dismissed
m1,2023-04-01,2023,Alpha Batter,Team A,Team B,55,35,6,2,8,1
m2,2023-04-05,2023,Alpha Batter,Team A,Team C,42,30,4,1,9,1
m3,2023-04-09,2023,Alpha Batter,Team A,Team D,48,32,5,1,7,0
m4,2023-04-14,2023,Alpha Batter,Team A,Team E,60,40,7,2,10,1
m1,2023-04-01,2023,Beta Hitter,Team B,Team A,5,6,1,0,4,1
m2,2023-04-05,2023,Beta Hitter,Team B,Team C,82,36,8,6,6,1
m3,2023-04-09,2023,Beta Hitter,Team B,Team D,0,2,0,0,2,1
m4,2023-04-14,2023,Beta Hitter,Team B,Team E,45,20,4,4,4,0
m1,2023-04-01,2023,Gamma Anchor,Team C,Team A,30,28,3,0,9,1
m2,2023-04-05,2023,Gamma Anchor,Team C,Team B,32,29,3,0,10,1
m3,2023-04-09,2023,Gamma Anchor,Team C,Team D,28,25,2,0,8,0
m4,2023-04-14,2023,Gamma Anchor,Team C,Team E,35,30,4,0,8,1
"""


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr("app.ml.clustering.MODEL_ARTIFACT_PATH", tmp_path / "test_model.joblib")
    monkeypatch.setattr("app.services.data_store.MODEL_ARTIFACT_PATH", tmp_path / "test_model.joblib")
    _, df = validate_csv_bytes(SAMPLE_MATCH_CSV.encode("utf-8"), "sample_match.csv")
    agg, logs = aggregate_from_match_logs(df)
    store.load_uploaded_dataset(
        dataset_name="sample_match.csv",
        dataset_type="match_wise",
        players_df=agg,
        match_logs_df=logs,
    )
    return TestClient(app)


def test_health_endpoint(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["dataset_loaded"] is True
    assert body["total_players"] == 3
    assert body["total_matches"] == 4


def test_validate_invalid_file_type():
    report, df = validate_csv_bytes(b"hello", "notes.txt")
    assert report.is_valid is False
    assert df is None
    assert len(report.errors) > 0


def test_validate_missing_columns():
    bad_csv = b"foo,bar\n1,2\n3,4\n"
    report, df = validate_csv_bytes(bad_csv, "bad.csv")
    assert report.is_valid is False
    assert report.dataset_type == "invalid"
    assert len(report.missing_required_columns) > 0
    assert df is None


def test_validate_detects_duplicates_and_missing():
    csv_bytes = (
        b"player,matches,runs,balls_faced\n"
        b"Player A,10,300,200\n"
        b"Player A,10,300,200\n"
        b"Player B,5,,100\n"
    )
    report, df = validate_csv_bytes(csv_bytes, "agg.csv")
    assert report.is_valid is True
    assert report.dataset_type == "aggregate"
    assert report.duplicate_rows == 1
    assert report.total_missing_cells == 1
    assert df is not None


def test_dashboard_and_player_endpoints(client):
    dash = client.get("/api/dashboard/summary?min_innings=1")
    assert dash.status_code == 200
    d = dash.json()
    assert d["highest_run_scorer"]["player"] == "Alpha Batter"
    assert d["highest_run_scorer"]["value"] == 205.0

    plist = client.get("/api/players?search=Alpha")
    assert plist.status_code == 200
    assert plist.json()["total"] == 1

    detail = client.get("/api/players/Alpha Batter")
    assert detail.status_code == 200
    assert detail.json()["stats"]["runs"] == 205
    assert detail.json()["consistency"] is not None

    missing = client.get("/api/players/Unknown Player XYZ")
    assert missing.status_code == 404


def test_compare_and_reports(client):
    comp = client.post("/api/compare", json={"players": ["Alpha Batter", "Beta Hitter"]})
    assert comp.status_code == 200
    body = comp.json()
    assert len(body["players"]) == 2
    assert len(body["radar_metrics"]) > 0

    csv_res = client.get("/api/reports/players.csv")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    df_export = pd.read_csv(io.StringIO(csv_res.text))
    assert len(df_export) == 3

    comp_csv = client.post(
        "/api/reports/comparison.csv", json={"players": ["Alpha Batter", "Beta Hitter"]}
    )
    assert comp_csv.status_code == 200
    assert "Alpha Batter" in comp_csv.text


def test_upload_aggregate_disables_consistency(client):
    agg_csv = (
        b"player,matches,runs,balls_faced\n"
        b"Agg1,20,500,380\n"
        b"Agg2,20,420,300\n"
        b"Agg3,15,280,220\n"
    )
    res = client.post(
        "/api/dataset/upload",
        files={"file": ("agg_only.csv", agg_csv, "text/csv")},
    )
    assert res.status_code == 200
    assert res.json()["dataset_type"] == "aggregate"

    cons = client.get("/api/consistency/Agg1")
    assert cons.status_code == 400
    assert "match-level" in cons.json()["detail"].lower()
