"""All database queries live here, so routes never build SQL themselves."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SymptomLog
from app.schemas import SymptomCreate


def add_log(db: Session, patient_id: str, entry: SymptomCreate) -> SymptomLog:
    log = SymptomLog(
        patient_id=patient_id,
        description=entry.description,
        severity=entry.severity,
        timestamp=entry.timestamp,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


def list_logs(db: Session, patient_id: str) -> list[SymptomLog]:
    """All logs for one patient, oldest first.

    id breaks ties between entries with the same timestamp, so the order is
    stable and matches the order they were logged in.
    """
    query = (
        select(SymptomLog)
        .where(SymptomLog.patient_id == patient_id)
        .order_by(SymptomLog.timestamp, SymptomLog.id)
    )
    return list(db.scalars(query))


def list_logs_since(db: Session, patient_id: str, since: datetime) -> list[SymptomLog]:
    """Logs for one patient at or after since, oldest first."""
    query = (
        select(SymptomLog)
        .where(SymptomLog.patient_id == patient_id, SymptomLog.timestamp >= since)
        .order_by(SymptomLog.timestamp, SymptomLog.id)
    )
    return list(db.scalars(query))
