"""HTTP layer: parse the request, call the repository, shape the response."""

from datetime import datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app import repository, summary, trends
from app.clock import utc_now
from app.database import get_db
from app.schemas import (
    PatientId,
    PatientSummary,
    SeverityTrend,
    SymptomCreate,
    SymptomCreated,
    SymptomList,
    SymptomRead,
    TimezoneName,
)

router = APIRouter(prefix="/api/patients/{patient_id}", tags=["symptoms"])

# Validation rules and messages for these live in app/schemas.py.
Patient = Annotated[PatientId, Path(examples=["DEMO"])]
Timezone = Annotated[TimezoneName, Query(examples=["Asia/Kolkata"])]
Db = Annotated[Session, Depends(get_db)]
# Injected rather than read inside the handler, so tests can pin "now".
Now = Annotated[datetime, Depends(utc_now)]


@router.post("/symptoms", status_code=status.HTTP_201_CREATED, response_model=SymptomCreated)
def create_symptom(patient_id: Patient, entry: SymptomCreate, db: Db) -> SymptomCreated:
    log = repository.add_log(db, patient_id, entry)
    return SymptomCreated(
        message="Symptom logged successfully",
        data=SymptomRead.model_validate(log),
    )


@router.get("/symptoms", response_model=SymptomList)
def list_symptoms(patient_id: Patient, db: Db) -> SymptomList:
    """All logs for the patient, oldest first. An unknown patient gets an empty list."""
    logs = repository.list_logs(db, patient_id)
    return SymptomList(data=[SymptomRead.model_validate(log) for log in logs])


@router.get("/severity-trend", response_model=SeverityTrend)
def severity_trend(patient_id: Patient, db: Db, now: Now, tz: Timezone = "UTC") -> SeverityTrend:
    """Average severity per local day for the last 30 days, including today."""
    zone = ZoneInfo(tz)
    today = now.astimezone(zone).date()
    since = trends.window_start(today, zone)
    logs = repository.list_logs_since(db, patient_id, since)
    return SeverityTrend(
        timezone=zone.key,
        days=trends.TREND_DAYS,
        points=trends.daily_averages(logs, today, zone),
    )


@router.get("/summary", response_model=PatientSummary)
def patient_summary(patient_id: Patient, db: Db, now: Now, tz: Timezone = "UTC") -> PatientSummary:
    """The last 30 days in one report for a doctor: totals, change, worst and recurring."""
    zone = ZoneInfo(tz)
    today = now.astimezone(zone).date()
    since = trends.window_start(today, zone, summary.SUMMARY_DAYS)
    logs = repository.list_logs_since(db, patient_id, since)
    return PatientSummary.model_validate(
        {
            "patient_id": patient_id,
            "generated_at": now,
            **summary.build_summary(logs, today, zone),
        },
        from_attributes=True,
    )
