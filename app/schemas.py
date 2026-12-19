"""Request and response shapes, with the validation rules and their messages.

Each input type carries its own user-facing error messages, so a rule and
the message that explains it are defined in one place. app/errors.py only
reshapes the errors; it doesn't know about individual fields.
"""

from collections.abc import Callable
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Any, Literal
from zoneinfo import available_timezones

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
    WrapValidator,
)
from pydantic_core import PydanticCustomError

from app.clock import utc_now

PATIENT_ID_PATTERN = r"^[A-Za-z0-9_-]{1,32}$"
DESCRIPTION_MAX_LENGTH = 500
SEVERITY_MIN, SEVERITY_MAX = 1, 10
# Allow for small clock differences between the browser and the server.
FUTURE_TOLERANCE = timedelta(minutes=5)
# Nothing in a symptom diary is older than this. It also keeps far-past
# values such as 0001-01-01T00:00+05:30 away from the UTC conversion, which
# would otherwise overflow and fail with a 500.
EARLIEST_TIMESTAMP = datetime(1900, 1, 1, tzinfo=timezone.utc)


def friendly(messages: dict[str, str], default: str) -> WrapValidator:
    """Replace a field's pydantic error with a plain message chosen by error type."""

    def validate(value: Any, handler: Callable[[Any], Any]) -> Any:
        try:
            return handler(value)
        except ValidationError as exc:
            kind = exc.errors()[0]["type"]
            raise PydanticCustomError("invalid", messages.get(kind, default)) from None

    return WrapValidator(validate)


# --- Input types ---------------------------------------------------------------

PatientId = Annotated[
    str,
    StringConstraints(pattern=PATIENT_ID_PATTERN),
    friendly({}, "Patient ID must be 1-32 letters, digits, hyphens or underscores"),
    # Upper-cased so p001 and P001 are the same patient.
    AfterValidator(str.upper),
]

# Stripped before the length check, so "   " counts as empty.
Description = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=DESCRIPTION_MAX_LENGTH),
    friendly(
        {
            "string_too_short": "Description can't be empty",
            "string_too_long": f"Description must be {DESCRIPTION_MAX_LENGTH} characters or fewer",
        },
        default="Description must be text",
    ),
]

# strict=True: "7", 7.0 and true are rejected instead of coerced to 7 / 1.
Severity = Annotated[
    int,
    Field(strict=True, ge=SEVERITY_MIN, le=SEVERITY_MAX),
    friendly({}, f"Severity must be a whole number from {SEVERITY_MIN} to {SEVERITY_MAX}"),
]


def _within_range(value: datetime) -> datetime:
    # Compared before converting: comparing aware datetimes can't overflow.
    if value < EARLIEST_TIMESTAMP:
        raise PydanticCustomError("invalid", "Timestamp must be on or after 1 January 1900")
    if value > utc_now() + FUTURE_TOLERANCE:
        raise PydanticCustomError("invalid", "Timestamp can't be in the future")
    return value.astimezone(timezone.utc)


# When the symptom happened. Must carry an offset so it is unambiguous.
Timestamp = Annotated[
    AwareDatetime,
    friendly(
        {
            "timezone_aware": "Timestamp must include a timezone offset, e.g. 2026-01-01T09:00:00Z",
        },
        default="Timestamp must be an ISO 8601 date and time",
    ),
    AfterValidator(_within_range),
]

_KNOWN_TIMEZONES = frozenset(available_timezones() | {"UTC"})


def _known_timezone(name: str) -> str:
    # A fixed list of names, which also rejects paths like "../etc".
    if name not in _KNOWN_TIMEZONES:
        raise PydanticCustomError(
            "invalid", "Unknown timezone. Use an IANA name such as Asia/Kolkata"
        )
    return name


# An IANA timezone name that ZoneInfo is guaranteed to accept.
TimezoneName = Annotated[str, StringConstraints(max_length=64), AfterValidator(_known_timezone)]


# --- Request bodies -------------------------------------------------------------


class SymptomCreate(BaseModel):
    """Body of POST /api/patients/{patient_id}/symptoms."""

    # Reject unknown keys so typos such as "severty" fail loudly.
    model_config = ConfigDict(extra="forbid")

    description: Description
    severity: Severity
    timestamp: Timestamp = Field(default_factory=utc_now)


# --- Responses --------------------------------------------------------------------


class SymptomRead(BaseModel):
    """A stored symptom log as returned by the API."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: str
    description: str
    severity: int
    timestamp: datetime
    created_at: datetime


class SymptomCreated(BaseModel):
    message: str
    data: SymptomRead


class SymptomList(BaseModel):
    data: list[SymptomRead]


class TrendPoint(BaseModel):
    date: date
    # None when nothing was logged that day (not 0, which would mean "no symptoms").
    average: float | None
    count: int


class SeverityTrend(BaseModel):
    timezone: str
    days: int
    points: list[TrendPoint]


class SummaryPeriod(BaseModel):
    start: date
    end: date
    days: int
    timezone: str


class SummaryTotals(BaseModel):
    entries: int
    days_logged: int
    # Averages are weighted by entry; None when nothing was logged.
    average_severity: float | None
    highest_severity: int | None


class SeverityChange(BaseModel):
    """Average of the first half of the period against the second half."""

    earlier_average: float
    recent_average: float
    # recent - earlier: negative means symptoms are getting milder.
    difference: float
    direction: Literal["improving", "worsening", "stable"]


class RecurringSymptom(BaseModel):
    description: str
    count: int
    average_severity: float
    last_logged: datetime


class PatientSummary(BaseModel):
    """GET /api/patients/{patient_id}/summary: a 30-day report for a doctor."""

    patient_id: str
    generated_at: datetime
    period: SummaryPeriod
    totals: SummaryTotals
    # None when one half of the period has no entries to compare.
    change: SeverityChange | None
    worst_entries: list[SymptomRead]
    recurring_symptoms: list[RecurringSymptom]
    entries: list[SymptomRead]
