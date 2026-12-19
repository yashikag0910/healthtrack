"""The demo seed script."""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import sessionmaker

from app import seed
from app.models import SymptomLog
from app.repository import list_logs


def run_seed(db_session, monkeypatch):
    factory = sessionmaker(bind=db_session.get_bind(), expire_on_commit=False)
    monkeypatch.setattr(seed, "SessionLocal", factory)
    monkeypatch.setattr(seed, "init_db", lambda: None)
    return seed.seed()


def test_seed_creates_demo_logs_within_the_last_30_days(db_session, monkeypatch):
    count = run_seed(db_session, monkeypatch)

    logs = list_logs(db_session, "DEMO")
    now = datetime.now(timezone.utc)
    assert count == len(logs) == 12
    assert all(now - timedelta(days=30) < log.timestamp <= now for log in logs)
    assert all(1 <= log.severity <= 10 for log in logs)


def test_seed_replaces_demo_logs_and_leaves_other_patients(db_session, monkeypatch):
    db_session.add(
        SymptomLog(
            patient_id="OTHER", description="x", severity=2, timestamp=datetime.now(timezone.utc)
        )
    )
    db_session.commit()

    run_seed(db_session, monkeypatch)
    run_seed(db_session, monkeypatch)

    db_session.expire_all()
    assert len(list_logs(db_session, "DEMO")) == 12
    assert len(list_logs(db_session, "OTHER")) == 1
