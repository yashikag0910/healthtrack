"""POST /api/patients/{patient_id}/symptoms: storing entries and validating input."""

from datetime import datetime, timedelta, timezone

import pytest

from tests.helpers import post_symptom


def test_valid_entry_is_stored_and_returned(client):
    response = post_symptom(
        client,
        description="Migraine behind left eye",
        severity=7,
        timestamp="2026-01-10T09:30:00Z",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["message"] == "Symptom logged successfully"
    data = body["data"]
    assert data["id"] > 0
    assert data["patient_id"] == "P001"
    assert data["description"] == "Migraine behind left eye"
    assert data["severity"] == 7
    assert data["timestamp"] == "2026-01-10T09:30:00Z"
    assert data["created_at"].endswith("Z")


def test_timestamp_defaults_to_now(client):
    before = datetime.now(timezone.utc)
    response = post_symptom(client)
    after = datetime.now(timezone.utc)

    stored = datetime.fromisoformat(response.json()["data"]["timestamp"])
    assert before - timedelta(seconds=1) <= stored <= after + timedelta(seconds=1)


def test_description_is_trimmed(client):
    response = post_symptom(client, description="   Nausea  \n")
    assert response.json()["data"]["description"] == "Nausea"


def test_patient_id_is_case_insensitive(client):
    response = post_symptom(client, patient_id="demo-1")
    assert response.json()["data"]["patient_id"] == "DEMO-1"


@pytest.mark.parametrize("severity", [1, 10])
def test_severity_boundaries_are_accepted(client, severity):
    assert post_symptom(client, severity=severity).status_code == 201


@pytest.mark.parametrize(
    "severity",
    [0, 11, -3, 5.5, 7.0, "7", True, None, [5]],
    ids=["zero", "eleven", "negative", "fraction", "float-whole", "string", "bool", "null", "list"],
)
def test_invalid_severity_is_rejected(client, severity):
    response = post_symptom(client, severity=severity)

    assert response.status_code == 422
    assert response.json() == {
        "message": "Validation failed",
        "errors": {"severity": "Severity must be a whole number from 1 to 10"},
    }


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        ("", "Description can't be empty"),
        ("   \t\n ", "Description can't be empty"),
        ("x" * 501, "Description must be 500 characters or fewer"),
        (123, "Description must be text"),
    ],
    ids=["empty", "whitespace", "too-long", "not-text"],
)
def test_invalid_description_is_rejected(client, description, expected):
    response = post_symptom(client, description=description)

    assert response.status_code == 422
    assert response.json()["errors"] == {"description": expected}


def test_description_at_max_length_is_accepted(client):
    assert post_symptom(client, description="x" * 500).status_code == 201


def test_missing_fields_are_each_reported(client):
    response = client.post("/api/patients/P001/symptoms", json={})

    assert response.status_code == 422
    assert response.json()["errors"] == {
        "description": "Description is required",
        "severity": "Severity is required",
    }


def test_future_timestamp_is_rejected(client):
    future = datetime.now(timezone.utc) + timedelta(hours=1)
    response = post_symptom(client, timestamp=future)

    assert response.status_code == 422
    assert response.json()["errors"] == {"timestamp": "Timestamp can't be in the future"}


def test_small_clock_skew_is_tolerated(client):
    slightly_ahead = datetime.now(timezone.utc) + timedelta(minutes=1)
    assert post_symptom(client, timestamp=slightly_ahead).status_code == 201


@pytest.mark.parametrize(
    ("timestamp", "expected"),
    [
        (
            "2026-01-10T09:30:00",
            "Timestamp must include a timezone offset, e.g. 2026-01-01T09:00:00Z",
        ),
        ("yesterday", "Timestamp must be an ISO 8601 date and time"),
    ],
    ids=["naive", "not-a-date"],
)
def test_bad_timestamp_is_rejected(client, timestamp, expected):
    response = post_symptom(client, timestamp=timestamp)

    assert response.status_code == 422
    assert response.json()["errors"] == {"timestamp": expected}


def test_unknown_field_is_rejected(client):
    response = post_symptom(client, severty=4)
    assert response.status_code == 422
    assert response.json()["errors"] == {"severty": "Unknown field"}


@pytest.mark.parametrize("patient_id", ["has space", "x" * 33, "semi;colon"])
def test_bad_patient_id_is_rejected(client, patient_id):
    response = post_symptom(client, patient_id=patient_id)

    assert response.status_code == 422
    assert "patient_id" in response.json()["errors"]


def test_malformed_json_is_rejected(client):
    response = client.post(
        "/api/patients/P001/symptoms",
        content='{"description": "Headache", "severity": ',
        headers={"Content-Type": "application/json"},
    )

    assert response.status_code == 422
    assert response.json() == {
        "message": "Malformed JSON",
        "errors": {"body": "Request body must be valid JSON"},
    }


def test_non_object_body_is_rejected(client):
    response = client.post("/api/patients/P001/symptoms", json=["Headache", 5])

    assert response.status_code == 422
    assert response.json()["errors"] == {"body": "Request body must be a JSON object"}


def test_rejected_entry_is_not_stored(client, db_session):
    from app.models import SymptomLog

    post_symptom(client, severity=11)
    assert db_session.query(SymptomLog).count() == 0


@pytest.mark.parametrize(
    "timestamp",
    ["1899-12-31T23:59:59Z", "0001-01-01T00:00:00Z", "0001-01-01T00:00:00+05:30"],
    ids=["just-before-1900", "year-one-utc", "year-one-offset-would-overflow"],
)
def test_timestamp_before_1900_is_rejected(client, timestamp):
    response = post_symptom(client, timestamp=timestamp)

    assert response.status_code == 422
    assert response.json()["errors"] == {
        "timestamp": "Timestamp must be on or after 1 January 1900"
    }


def test_timestamp_on_1900_boundary_is_accepted(client):
    assert post_symptom(client, timestamp="1900-01-01T00:00:00Z").status_code == 201
