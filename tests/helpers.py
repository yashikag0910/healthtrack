"""Small helpers shared by the API tests."""

from datetime import datetime

from fastapi.testclient import TestClient


def post_symptom(client: TestClient, patient_id: str = "P001", **body):
    """POST a symptom, filling in valid defaults for anything not given."""
    body.setdefault("description", "Headache")
    body.setdefault("severity", 5)
    if isinstance(body.get("timestamp"), datetime):
        body["timestamp"] = body["timestamp"].isoformat()
    return client.post(f"/api/patients/{patient_id}/symptoms", json=body)
