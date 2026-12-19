"""Unexpected server errors return JSON, not a stack trace."""

from fastapi.testclient import TestClient

from app import repository
from app.main import app


def test_unexpected_error_returns_json_500(db_session, monkeypatch):
    def broken(*args, **kwargs):
        raise RuntimeError("database exploded: secret connection string")

    monkeypatch.setattr(repository, "add_log", broken)
    client = TestClient(app, raise_server_exceptions=False)

    response = client.post("/api/patients/P001/symptoms", json={"description": "x", "severity": 3})

    assert response.status_code == 500
    assert response.json() == {"message": "Internal server error"}
    assert "secret" not in response.text
