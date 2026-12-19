"""Doctor summary: the pure build_summary function and the endpoint."""

from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

from app.summary import build_summary, normalize
from tests.helpers import post_symptom

UTC = ZoneInfo("UTC")
TODAY = date(2026, 3, 30)  # period is 1-30 March; the recent half starts 16 March
_ids = iter(range(1, 10_000))


def log(day: int, severity: int, description: str = "Headache", hour: int = 12):
    return SimpleNamespace(
        id=next(_ids),
        description=description,
        severity=severity,
        timestamp=datetime(2026, 3, day, hour, tzinfo=timezone.utc),
    )


def summary(logs):
    return build_summary(logs, TODAY, UTC)


# --- totals --------------------------------------------------------------------


def test_empty_period_has_no_averages_or_change():
    result = summary([])

    assert result["totals"] == {
        "entries": 0,
        "days_logged": 0,
        "average_severity": None,
        "highest_severity": None,
    }
    assert result["change"] is None
    assert result["worst_entries"] == []
    assert result["recurring_symptoms"] == []


def test_totals_count_entries_and_distinct_days():
    result = summary([log(2, 4), log(2, 6, hour=18), log(20, 9)])

    assert result["totals"] == {
        "entries": 3,
        "days_logged": 2,
        "average_severity": 6.3,  # (4 + 6 + 9) / 3, weighted by entry
        "highest_severity": 9,
    }
    assert result["period"] == {
        "start": date(2026, 3, 1),
        "end": TODAY,
        "days": 30,
        "timezone": "UTC",
    }


# --- change ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("earlier", "recent", "difference", "direction"),
    [
        ([8, 6], [3], -4.0, "improving"),
        ([3], [7, 9], 5.0, "worsening"),
        ([5], [5, 6], 0.5, "worsening"),
        ([5], [5, 5, 6], 0.3, "stable"),
    ],
    ids=["improving", "worsening", "threshold", "stable"],
)
def test_change_compares_the_two_halves(earlier, recent, difference, direction):
    logs = [log(5, s) for s in earlier] + [log(25, s) for s in recent]

    change = summary(logs)["change"]

    assert change["difference"] == difference
    assert change["direction"] == direction


def test_halves_split_at_day_16():
    change = summary([log(15, 2), log(16, 8)])["change"]
    assert (change["earlier_average"], change["recent_average"]) == (2.0, 8.0)


def test_no_change_when_one_half_is_empty():
    assert summary([log(20, 5), log(25, 7)])["change"] is None


# --- worst entries -----------------------------------------------------------------


def test_worst_entries_are_highest_severity_then_most_recent():
    logs = [log(3, 9, "old nine"), log(10, 4), log(20, 9, "new nine"), log(25, 7), log(28, 2)]

    worst = summary(logs)["worst_entries"]

    assert [(e.description, e.severity) for e in worst] == [
        ("new nine", 9),
        ("old nine", 9),
        ("Headache", 7),
    ]


# --- recurring symptoms ------------------------------------------------------------


@pytest.mark.parametrize(
    "variant", ["Mild headache", "mild headache", "  MILD   headache. ", "Mild headache!"]
)
def test_normalize_matches_small_differences(variant):
    assert normalize(variant) == "mild headache"


def test_recurring_symptoms_group_variants_and_skip_one_offs():
    logs = [
        log(2, 4, "Mild headache"),
        log(9, 6, "mild headache."),
        log(12, 3, "Back pain"),
        log(14, 5, "back pain"),
        log(18, 7, "Back Pain"),
        log(20, 8, "Rash"),
    ]

    recurring = summary(logs)["recurring_symptoms"]

    assert [(r["description"], r["count"], r["average_severity"]) for r in recurring] == [
        ("Back Pain", 3, 5.0),  # most frequent first, shown as last written
        ("mild headache.", 2, 5.0),
    ]
    assert recurring[0]["last_logged"] == datetime(2026, 3, 18, 12, tzinfo=timezone.utc)


def test_entries_are_listed_oldest_first():
    entries = summary([log(20, 1), log(3, 2), log(11, 3)])["entries"]
    assert [e.timestamp.day for e in entries] == [3, 11, 20]


# --- endpoint ------------------------------------------------------------------------


def test_summary_endpoint(client, frozen_now):
    old = frozen_now - timedelta(days=40)
    post_symptom(client, description="Too old", severity=10, timestamp=old)
    post_symptom(
        client, description="Migraine", severity=8, timestamp=frozen_now - timedelta(days=25)
    )
    post_symptom(
        client, description="migraine", severity=4, timestamp=frozen_now - timedelta(days=2)
    )
    post_symptom(client, patient_id="OTHER", severity=10, timestamp=frozen_now)

    response = client.get("/api/patients/p001/summary", params={"tz": "Asia/Kolkata"})

    assert response.status_code == 200
    body = response.json()
    assert body["patient_id"] == "P001"
    assert body["generated_at"] == "2026-03-30T15:00:00Z"
    assert body["period"] == {
        "start": "2026-03-01",
        "end": "2026-03-30",
        "days": 30,
        "timezone": "Asia/Kolkata",
    }
    assert body["totals"]["entries"] == 2
    assert body["change"]["direction"] == "improving"
    assert body["worst_entries"][0]["description"] == "Migraine"
    assert body["recurring_symptoms"][0]["count"] == 2
    assert [e["description"] for e in body["entries"]] == ["Migraine", "migraine"]


def test_summary_endpoint_validates_timezone(client):
    response = client.get("/api/patients/P001/summary", params={"tz": "Nowhere/Land"})
    assert response.status_code == 422
    assert "tz" in response.json()["errors"]
