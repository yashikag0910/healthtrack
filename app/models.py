"""ORM models."""

from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base, UtcDateTime


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SymptomLog(Base):
    """One symptom entry logged by a patient."""

    __tablename__ = "symptom_logs"
    __table_args__ = (
        # Second line of defence: the API validates severity, but the database
        # also refuses out-of-range values written by any other code path.
        CheckConstraint("severity BETWEEN 1 AND 10", name="ck_symptom_logs_severity_range"),
        # Every read filters by patient and sorts by timestamp.
        Index("ix_symptom_logs_patient_timestamp", "patient_id", "timestamp"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    patient_id: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[int] = mapped_column(Integer, nullable=False)
    # When the symptom happened (supplied by the patient, defaults to now).
    timestamp: Mapped[datetime] = mapped_column(UtcDateTime, nullable=False)
    # When the entry was recorded on the server.
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, nullable=False, default=utc_now)
