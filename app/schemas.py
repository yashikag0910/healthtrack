"""Request and response shapes, with the validation rules for input."""

from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)

PATIENT_ID_PATTERN = r"^[A-Za-z0-9_-]{1,32}$"
DESCRIPTION_MAX_LENGTH = 500
SEVERITY_MIN, SEVERITY_MAX = 1, 10
# Allow for small clock differences between the browser and the server.
FUTURE_TOLERANCE = timedelta(minutes=5)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SymptomCreate(BaseModel):
    """Body of POST /api/patients/{patient_id}/symptoms."""

    # Reject unknown keys so typos such as "severty" fail loudly.
    model_config = ConfigDict(extra="forbid")

    # Stripped before the length check, so "   " counts as empty.
    description: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=DESCRIPTION_MAX_LENGTH),
    ]
    # strict=True: "7", 7.0 and true are rejected instead of coerced to 7 / 1.
    severity: Annotated[int, Field(strict=True, ge=SEVERITY_MIN, le=SEVERITY_MAX)]
    # When the symptom happened. Must carry an offset so it is unambiguous.
    timestamp: AwareDatetime = Field(default_factory=utc_now)

    @field_validator("timestamp")
    @classmethod
    def not_in_future(cls, value: datetime) -> datetime:
        if value > utc_now() + FUTURE_TOLERANCE:
            raise ValueError("timestamp is in the future")
        return value.astimezone(timezone.utc)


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


class TrendPoint(BaseModel):
    date: date
    # None when nothing was logged that day (not 0, which would mean "no symptoms").
    average: float | None
    count: int


class SeverityTrend(BaseModel):
    timezone: str
    days: int
    points: list[TrendPoint]
