from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.medication_event import MedicationEvent
from app.schemas.medication_event import MedicationEventCreate, MedicationEventRead

router = APIRouter(prefix="/medication-events", tags=["medication-events"])


@router.get("/", response_model=list[MedicationEventRead])
def list_medication_events(patient_id: int | None = None, skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    query = db.query(MedicationEvent)
    if patient_id is not None:
        query = query.filter(MedicationEvent.patient_id == patient_id)
    return query.order_by(MedicationEvent.event_date).offset(skip).limit(limit).all()


@router.post("/", response_model=MedicationEventRead, status_code=201)
def create_medication_event(payload: MedicationEventCreate, db: Session = Depends(get_db)):
    event = MedicationEvent(**payload.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("/{event_id}", response_model=MedicationEventRead)
def get_medication_event(event_id: int, db: Session = Depends(get_db)):
    event = db.query(MedicationEvent).filter(MedicationEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Medication event not found")
    return event


@router.delete("/{event_id}", status_code=204)
def delete_medication_event(event_id: int, db: Session = Depends(get_db)):
    event = db.query(MedicationEvent).filter(MedicationEvent.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Medication event not found")
    db.delete(event)
    db.commit()
