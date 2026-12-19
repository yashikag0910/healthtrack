"""HTTP layer: parse the request, call the repository, shape the response."""

from datetime import datetime
from functools import lru_cache
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError, available_timezones

from fastapi import APIRouter, Depends, Path, Query, status
from fastapi.exceptions import RequestValidationError
from sqlalchemy.orm import Session

from app import repository, trends
from app.clock import utc_now
from app.database import get_db
from app.schemas import (
    PATIENT_ID_PATTERN,
    SeverityTrend,
    SymptomCreate,
    SymptomCreated,
    SymptomRead,
)

router = APIRouter(prefix="/api/patients/{patient_id}", tags=["symptoms"])


def normalized_patient_id(
    patient_id: Annotated[str, Path(pattern=PATIENT_ID_PATTERN, examples=["DEMO"])],
) -> str:
    """Validate the patient ID and upper-case it, so p001 and P001 are the same patient."""
    return patient_id.upper()


@lru_cache(maxsize=1)
def known_timezones() -> frozenset[str]:
    return frozenset(available_timezones() | {"UTC"})


def timezone_param(
    tz: Annotated[str, Query(max_length=64, examples=["Asia/Kolkata"])] = "UTC",
) -> ZoneInfo:
    """Resolve an IANA timezone name, or fail with the usual 422 shape."""
    # Checking against the known list first also rejects paths like "../etc".
    if tz in known_timezones():
        try:
            return ZoneInfo(tz)
        except (ZoneInfoNotFoundError, ValueError):
            pass
    raise RequestValidationError(
        [{"type": "timezone", "loc": ("query", "tz"), "msg": "Unknown timezone", "input": tz}]
    )


PatientId = Annotated[str, Depends(normalized_patient_id)]
Timezone = Annotated[ZoneInfo, Depends(timezone_param)]
Db = Annotated[Session, Depends(get_db)]
# Injected rather than read inside the handler, so tests can pin "now".
Now = Annotated[datetime, Depends(utc_now)]


@router.post("/symptoms", status_code=status.HTTP_201_CREATED, response_model=SymptomCreated)
def create_symptom(patient_id: PatientId, entry: SymptomCreate, db: Db) -> SymptomCreated:
    log = repository.add_log(db, patient_id, entry)
    return SymptomCreated(
        message="Symptom logged successfully",
        data=SymptomRead.model_validate(log),
    )


@router.get("/symptoms", response_model=list[SymptomRead])
def list_symptoms(patient_id: PatientId, db: Db) -> list[SymptomRead]:
    """All logs for the patient, oldest first. An unknown patient gets []."""
    return [SymptomRead.model_validate(log) for log in repository.list_logs(db, patient_id)]


@router.get("/severity-trend", response_model=SeverityTrend)
def severity_trend(patient_id: PatientId, tz: Timezone, db: Db, now: Now) -> SeverityTrend:
    """Average severity per local day for the last 30 days, including today."""
    today = now.astimezone(tz).date()
    since = trends.window_start(today, tz)
    logs = repository.list_logs_since(db, patient_id, since)
    return SeverityTrend(
        timezone=tz.key,
        days=trends.TREND_DAYS,
        points=trends.daily_averages(logs, today, tz),
    )
