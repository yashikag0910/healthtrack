"""Fill the database with demo data for patient DEMO.

    python -m app.seed

Running it again replaces DEMO's logs, so the demo always starts the same way.
"""

from datetime import datetime, timedelta

from sqlalchemy import delete

from app.database import SessionLocal, init_db
from app.models import SymptomLog

DEMO_PATIENT = "DEMO"

# (days ago, hour of day in the machine's local time, description, severity)
DEMO_LOGS = [
    (28, 8, "Headache after waking up", 6),
    (26, 14, "Mild headache", 4),
    (24, 19, "Nausea after dinner", 5),
    (21, 9, "Headache, sensitive to light", 8),
    (21, 17, "Headache eased after rest", 5),
    (18, 7, "Lower back pain", 3),
    (15, 13, "Headache and dizziness", 7),
    (12, 10, "Fatigue", 4),
    (9, 8, "Mild headache", 3),
    (6, 20, "Lower back pain after gym", 5),
    (3, 9, "Slight headache", 2),
    (1, 11, "Feeling much better", 1),
]


def seed() -> int:
    init_db()
    # Local time, so the demo reads naturally ("08:00", not "01:30") wherever it runs.
    now = datetime.now().astimezone().replace(minute=0, second=0, microsecond=0)
    with SessionLocal() as db:
        db.execute(delete(SymptomLog).where(SymptomLog.patient_id == DEMO_PATIENT))
        for days_ago, hour, description, severity in DEMO_LOGS:
            timestamp = (now - timedelta(days=days_ago)).replace(hour=hour)
            db.add(
                SymptomLog(
                    patient_id=DEMO_PATIENT,
                    description=description,
                    severity=severity,
                    timestamp=timestamp,
                )
            )
        db.commit()
    return len(DEMO_LOGS)


if __name__ == "__main__":
    count = seed()
    print(f"Seeded {count} symptom logs for patient {DEMO_PATIENT}.")
