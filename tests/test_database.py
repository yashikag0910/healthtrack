"""The UtcDateTime column type and the health check."""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.exc import StatementError

from app.database import UtcDateTime
from app.models import SymptomLog


def test_none_passes_through_both_ways():
    column = UtcDateTime()
    assert column.process_bind_param(None, None) is None
    assert column.process_result_value(None, None) is None


def test_offset_is_converted_to_utc_on_write():
    ist = timezone(timedelta(hours=5, minutes=30))
    stored = UtcDateTime().process_bind_param(datetime(2026, 1, 1, 9, 0, tzinfo=ist), None)
    assert stored == datetime(2026, 1, 1, 3, 30)  # naive UTC


def test_naive_datetime_is_refused(db_session):
    db_session.add(
        SymptomLog(patient_id="P1", description="x", severity=3, timestamp=datetime(2026, 1, 1))
    )
    with pytest.raises(StatementError, match="timezone-aware"):
        db_session.commit()


def test_database_rejects_out_of_range_severity(db_session):
    from sqlalchemy.exc import IntegrityError

    db_session.add(
        SymptomLog(
            patient_id="P1", description="x", severity=11, timestamp=datetime.now(timezone.utc)
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()


def test_health_check(client):
    assert client.get("/api/health").json() == {"status": "ok"}
