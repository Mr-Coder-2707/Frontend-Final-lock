from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import main
from authentication import CurrentUser
import pipeline


@pytest.fixture
def authenticated_client():
    main.app.dependency_overrides[main.get_current_user] = lambda: CurrentUser(
        user_id="user-1",
        email="user@example.com",
        full_name="Test User",
        company_id="company-1",
        role="admin",
    )
    try:
        with TestClient(main.app) as client:
            yield client
    finally:
        main.app.dependency_overrides.clear()


def test_health_endpoint():
    with TestClient(main.app) as client:
        response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_upload_is_company_scoped(monkeypatch, authenticated_client):
    async def fake_ingest_file(uploaded_file, company_id):
        assert company_id == "company-1"
        return {"status": "STORED"}
    monkeypatch.setattr(main, "ingest_file", fake_ingest_file)
    response = authenticated_client.post(
        "/api/v1/ingestion/file",
        files={"file": ("report.csv", b"energy", "text/csv")},
    )
    assert response.status_code == 201


def test_upload_requires_authentication():
    with TestClient(main.app) as client:
        response = client.post(
            "/api/v1/ingestion/file",
            files={"file": ("report.csv", b"energy", "text/csv")},
        )
    assert response.status_code == 401


def test_migration_creates_upload_database():
    with TestClient(main.app):
        pass
    assert Path(pipeline.DATABASE_PATH).exists()


def test_report_is_company_scoped(monkeypatch, authenticated_client):
    monkeypatch.setattr(main, "get_report", lambda company_id, upload_id: None)
    response = authenticated_client.get("/api/v1/reports/upload-1")
    assert response.status_code == 404


def test_ingestion_result_endpoint_returns_stored_output(monkeypatch, authenticated_client):
    result = {"file_id": "upload-1", "outputs": {"original_file_stored": True}}
    monkeypatch.setattr(
        main,
        "get_ingestion_result",
        lambda company_id, upload_id: result if company_id == "company-1" else None,
    )
    response = authenticated_client.get("/api/v1/ingestion/result/upload-1")
    assert response.status_code == 200
    assert response.json() == result


def test_logs_returns_message_when_no_log_file(monkeypatch, authenticated_client):
    monkeypatch.delenv("LOG_FILE", raising=False)
    response = authenticated_client.get("/api/v1/logs")
    assert response.status_code == 200
    data = response.json()
    assert "message" in data
    assert data["logs"] == []


def test_logs_returns_entries_from_file(monkeypatch, tmp_path, authenticated_client):
    log_file = tmp_path / "app.log"
    log_file.write_text(
        '{"timestamp":"2026-11-18T10:00:00Z","level":"INFO","message":"company log","company_id":"company-1"}\n'
        '{"timestamp":"2026-11-18T10:01:00Z","level":"ERROR","message":"other company log","company_id":"company-2"}\n'
        '{"timestamp":"2026-11-18T10:02:00Z","level":"ERROR","message":"same company error","company_id":"company-1"}\n'
    )
    monkeypatch.setenv("LOG_FILE", str(log_file))
    response = authenticated_client.get("/api/v1/logs?limit=10")
    assert response.status_code == 200
    data = response.json()
    assert data["count"] == 2
    assert "log_file" not in data
    assert data["logs"][0]["level"] == "INFO"
    assert data["logs"][1]["level"] == "ERROR"
    assert all(entry["company_id"] == "company-1" for entry in data["logs"])
