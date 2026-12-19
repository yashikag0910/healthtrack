"""HTTP layer: parse the request, call the repository, shape the response."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.orm import Session

from app import repository
from app.database import get_db
from app.schemas import PATIENT_ID_PATTERN, SymptomCreate, SymptomCreated, SymptomRead

router = APIRouter(prefix="/api/patients/{patient_id}", tags=["symptoms"])


def normalized_patient_id(
    patient_id: Annotated[str, Path(pattern=PATIENT_ID_PATTERN, examples=["DEMO"])],
) -> str:
    """Validate the patient ID and upper-case it, so p001 and P001 are the same patient."""
    return patient_id.upper()


PatientId = Annotated[str, Depends(normalized_patient_id)]
Db = Annotated[Session, Depends(get_db)]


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
