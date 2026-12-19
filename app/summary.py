"""A 30-day summary of one patient's logs, written for their doctor.

Plain Python over a list of logs, like trends.py, so every rule here is
tested without a database or HTTP.
"""

import re
from collections import defaultdict
from collections.abc import Sequence
from datetime import date, timedelta
from zoneinfo import ZoneInfo

from app.models import SymptomLog

SUMMARY_DAYS = 30
WORST_ENTRIES = 3
MAX_RECURRING = 5
# A change in average smaller than this is reported as "stable".
STABLE_THRESHOLD = 0.5


def normalize(description: str) -> str:
    """Key used to spot the same symptom written slightly differently.

    "Mild headache", "mild  headache." and "MILD HEADACHE!" all match. It
    does not understand meaning: "headache" and "migraine" stay separate.
    """
    collapsed = re.sub(r"\s+", " ", description.casefold()).strip()
    return collapsed.rstrip(".!?,;: ")


def _average(scores: Sequence[int]) -> float | None:
    return round(sum(scores) / len(scores), 1) if scores else None


def _change(logs: Sequence[SymptomLog], midpoint: date, tz: ZoneInfo) -> dict | None:
    """Compare the average of the earlier half of the period with the recent half."""
    earlier = [log.severity for log in logs if log.timestamp.astimezone(tz).date() < midpoint]
    recent = [log.severity for log in logs if log.timestamp.astimezone(tz).date() >= midpoint]
    if not earlier or not recent:
        return None  # nothing to compare against
    earlier_avg, recent_avg = _average(earlier), _average(recent)
    difference = round(recent_avg - earlier_avg, 1)
    if abs(difference) < STABLE_THRESHOLD:
        direction = "stable"
    else:
        direction = "worsening" if difference > 0 else "improving"
    return {
        "earlier_average": earlier_avg,
        "recent_average": recent_avg,
        "difference": difference,
        "direction": direction,
    }


def _recurring(logs: Sequence[SymptomLog]) -> list[dict]:
    """Symptoms logged at least twice, most frequent first."""
    groups: dict[str, list[SymptomLog]] = defaultdict(list)
    for log in logs:
        groups[normalize(log.description)].append(log)

    recurring = []
    for entries in groups.values():
        if len(entries) < 2:
            continue
        latest = max(entries, key=lambda log: (log.timestamp, log.id))
        recurring.append(
            {
                "description": latest.description,  # as the patient last wrote it
                "count": len(entries),
                "average_severity": _average([log.severity for log in entries]),
                "last_logged": latest.timestamp,
            }
        )
    recurring.sort(key=lambda item: (-item["count"], -item["average_severity"]))
    return recurring[:MAX_RECURRING]


def build_summary(
    logs: Sequence[SymptomLog], today: date, tz: ZoneInfo, days: int = SUMMARY_DAYS
) -> dict:
    """Headline numbers, direction of change, worst entries and recurring symptoms.

    logs must already be limited to the period (see trends.window_start).
    """
    start = today - timedelta(days=days - 1)
    severities = [log.severity for log in logs]
    days_logged = {log.timestamp.astimezone(tz).date() for log in logs}
    # Worst first; among equal severities, the most recent first.
    worst = sorted(logs, key=lambda log: (log.severity, log.timestamp, log.id), reverse=True)

    return {
        "period": {"start": start, "end": today, "days": days, "timezone": tz.key},
        "totals": {
            "entries": len(logs),
            "days_logged": len(days_logged),
            "average_severity": _average(severities),
            "highest_severity": max(severities, default=None),
        },
        "change": _change(logs, start + timedelta(days=days // 2), tz),
        "worst_entries": worst[:WORST_ENTRIES],
        "recurring_symptoms": _recurring(logs),
        "entries": sorted(logs, key=lambda log: (log.timestamp, log.id)),
    }
