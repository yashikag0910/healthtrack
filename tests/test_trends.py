"""Severity trend: the pure averaging function and the HTTP endpoint."""

from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from app.trends import daily_averages, window_start
from tests.helpers import post_symptom

UTC = ZoneInfo("UTC")
KOLKATA = ZoneInfo("Asia/Kolkata")
TODAY = date(2026, 3, 30)


def log(when: datetime, severity: int):
    return SimpleNamespace(timestamp=when, severity=severity)


def point_for(points, day: date):
    return next(p for p in points if p["date"] == day)


# --- daily_averages (no database) -------------------------------------------


def test_returns_one_point_per_day_ending_today():
    points = daily_averages([], TODAY, UTC)

    assert len(points) == 30
    assert points[0]["date"] == date(2026, 3, 1)
    assert points[-1]["date"] == TODAY


def test_entries_on_the_same_day_are_averaged():
    logs = [
        log(datetime(2026, 3, 20, 8, tzinfo=timezone.utc), 4),
        log(datetime(2026, 3, 20, 20, tzinfo=timezone.utc), 7),
    ]

    assert point_for(daily_averages(logs, TODAY, UTC), date(2026, 3, 20)) == {
        "date": date(2026, 3, 20),
        "average": 5.5,
        "count": 2,
    }


def test_average_is_rounded_to_two_places():
    logs = [
        log(datetime(2026, 3, 20, h, tzinfo=timezone.utc), s) for h, s in [(1, 1), (2, 1), (3, 2)]
    ]
    assert point_for(daily_averages(logs, TODAY, UTC), date(2026, 3, 20))["average"] == 1.33


def test_day_without_logs_is_null_not_zero():
    logs = [log(datetime(2026, 3, 20, 8, tzinfo=timezone.utc), 6)]

    empty_day = point_for(daily_averages(logs, TODAY, UTC), date(2026, 3, 21))

    assert empty_day == {"date": date(2026, 3, 21), "average": None, "count": 0}


def test_entries_outside_the_window_are_ignored():
    logs = [
        log(datetime(2026, 2, 28, 12, tzinfo=timezone.utc), 9),  # 30 days ago
        log(datetime(2026, 3, 1, 12, tzinfo=timezone.utc), 3),  # 29 days ago
    ]
    points = daily_averages(logs, TODAY, UTC)

    assert sum(p["count"] for p in points) == 1
    assert points[0] == {"date": date(2026, 3, 1), "average": 3.0, "count": 1}


def test_groups_by_local_day_not_utc_day():
    # 02:00 on 21 March in Kolkata is 20:30 on 20 March in UTC.
    two_am_ist = datetime(2026, 3, 21, 2, 0, tzinfo=KOLKATA).astimezone(timezone.utc)
    points = daily_averages([log(two_am_ist, 8)], TODAY, KOLKATA)

    assert point_for(points, date(2026, 3, 21))["count"] == 1
    assert point_for(points, date(2026, 3, 20))["count"] == 0


def test_window_starts_at_local_midnight():
    start = window_start(TODAY, KOLKATA)
    assert start == datetime(2026, 3, 1, 0, 0, tzinfo=KOLKATA)
    assert start.tzinfo == timezone.utc


# --- GET /api/patients/{id}/severity-trend -----------------------------------


def get_trend(client, patient_id="P001", **params):
    return client.get(f"/api/patients/{patient_id}/severity-trend", params=params)


def test_endpoint_returns_30_points_with_averages(client):
    now = datetime.now(timezone.utc).replace(microsecond=0)
    post_symptom(client, severity=4, timestamp=now - timedelta(minutes=2))
    post_symptom(client, severity=7, timestamp=now - timedelta(minutes=1))
    post_symptom(client, patient_id="OTHER", severity=10, timestamp=now)

    response = get_trend(client, tz="UTC")

    assert response.status_code == 200
    body = response.json()
    assert body["timezone"] == "UTC"
    assert len(body["points"]) == 30
    today = body["points"][-1]
    # The two entries were 1-2 minutes ago; near midnight one may fall on yesterday.
    assert sum(p["count"] for p in body["points"]) == 2
    if today["count"] == 2:
        assert today["average"] == 5.5


def test_endpoint_excludes_entries_older_than_the_window(client):
    old = datetime.now(timezone.utc) - timedelta(days=31)
    post_symptom(client, severity=9, timestamp=old)

    points = get_trend(client, tz="UTC").json()["points"]

    assert all(p["average"] is None for p in points)


def test_endpoint_defaults_to_utc(client):
    assert get_trend(client).json()["timezone"] == "UTC"


def test_unknown_timezone_is_rejected(client):
    response = get_trend(client, tz="Mars/Olympus_Mons")

    assert response.status_code == 422
    assert response.json() == {
        "message": "Validation failed",
        "errors": {"tz": "Unknown timezone. Use an IANA name such as Asia/Kolkata"},
    }


def test_timezone_path_tricks_are_rejected(client):
    assert get_trend(client, tz="../../etc/passwd").status_code == 422
