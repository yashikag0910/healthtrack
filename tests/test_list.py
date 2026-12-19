"""GET /api/patients/{patient_id}/symptoms: retrieval and ordering."""

from datetime import datetime, timedelta, timezone

from tests.helpers import post_symptom

BASE = datetime(2026, 3, 1, 12, 0, tzinfo=timezone.utc)


def get_logs(client, patient_id="P001"):
    response = client.get(f"/api/patients/{patient_id}/symptoms")
    assert response.status_code == 200
    return response.json()["data"]


def test_logs_come_back_sorted_by_timestamp_ascending(client):
    # Five unique timestamps, inserted out of order.
    offsets_in_insert_order = [3, 0, 4, 1, 2]
    for day in offsets_in_insert_order:
        post_symptom(client, description=f"day {day}", timestamp=BASE + timedelta(days=day))

    logs = get_logs(client)

    assert [log["description"] for log in logs] == ["day 0", "day 1", "day 2", "day 3", "day 4"]
    timestamps = [log["timestamp"] for log in logs]
    assert timestamps == sorted(timestamps)


def test_same_timestamp_keeps_insertion_order(client):
    for name in ["first", "second", "third"]:
        post_symptom(client, description=name, timestamp=BASE)

    assert [log["description"] for log in get_logs(client)] == ["first", "second", "third"]


def test_patients_only_see_their_own_logs(client):
    post_symptom(client, patient_id="ALICE", description="Alice's cough")
    post_symptom(client, patient_id="BOB", description="Bob's rash")

    assert [log["description"] for log in get_logs(client, "ALICE")] == ["Alice's cough"]
    assert [log["description"] for log in get_logs(client, "BOB")] == ["Bob's rash"]


def test_patient_id_lookup_is_case_insensitive(client):
    post_symptom(client, patient_id="P001")
    assert len(get_logs(client, "p001")) == 1


def test_unknown_patient_returns_empty_list(client):
    response = client.get("/api/patients/NOBODY/symptoms")
    assert response.json() == {"data": []}


def test_offset_timestamp_round_trips_as_same_instant(client):
    post_symptom(client, timestamp="2026-03-01T09:00:00+05:30")

    stored = get_logs(client)[0]["timestamp"]

    assert stored == "2026-03-01T03:30:00Z"
    assert datetime.fromisoformat(stored) == datetime.fromisoformat("2026-03-01T09:00:00+05:30")


def test_bad_patient_id_is_rejected(client):
    response = client.get("/api/patients/bad id!/symptoms")
    assert response.status_code == 422
    assert "patient_id" in response.json()["errors"]
