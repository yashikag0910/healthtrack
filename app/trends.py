"""Daily severity averages for the trend chart.

Kept apart from the queries and routes: it is plain Python over a list of
logs, so it can be tested without a database or HTTP.
"""

from collections import defaultdict
from collections.abc import Iterable
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.models import SymptomLog

TREND_DAYS = 30


def window_start(today: date, tz: ZoneInfo, days: int = TREND_DAYS) -> datetime:
    """UTC instant at which the window opens: local midnight, days - 1 days ago."""
    first_day = today - timedelta(days=days - 1)
    return datetime.combine(first_day, time.min, tzinfo=tz).astimezone(timezone.utc)


def daily_averages(
    logs: Iterable[SymptomLog], today: date, tz: ZoneInfo, days: int = TREND_DAYS
) -> list[dict]:
    """One point per local day, oldest first, ending with today.

    Days with no logs get average None rather than 0: a 0 would look like a
    symptom-free day, which is not what "nothing logged" means.
    """
    by_day: dict[date, list[int]] = defaultdict(list)
    for log in logs:
        # Group by the patient's local day: 01:00 in Kolkata is still the
        # previous day in UTC.
        by_day[log.timestamp.astimezone(tz).date()].append(log.severity)

    points = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        scores = by_day.get(day, [])
        average = round(sum(scores) / len(scores), 2) if scores else None
        points.append({"date": day, "average": average, "count": len(scores)})
    return points
