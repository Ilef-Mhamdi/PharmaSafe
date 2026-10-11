from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.medication import Medication
from app.schemas.medication import MedicationCreate, MedicationRead, MedicationUpdate

router = APIRouter(prefix="/medications", tags=["medications"])


@router.get("/", response_model=list[MedicationRead])
def list_medications(
    q: str | None = None,
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    """List medications, optionally filtered by a name search (`q`)."""
    query = db.query(Medication)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Medication.name.ilike(like), Medication.normalized_name.ilike(like)))
    return query.order_by(Medication.name).offset(skip).limit(limit).all()


@router.post("/", response_model=MedicationRead, status_code=201)
def create_medication(payload: MedicationCreate, db: Session = Depends(get_db)):
    medication = Medication(**payload.model_dump())
    db.add(medication)
    db.commit()
    db.refresh(medication)
    return medication


@router.get("/{medication_id}", response_model=MedicationRead)
def get_medication(medication_id: int, db: Session = Depends(get_db)):
    medication = db.query(Medication).filter(Medication.id == medication_id).first()
    if not medication:
        raise HTTPException(status_code=404, detail="Medication not found")
    return medication


@router.patch("/{medication_id}", response_model=MedicationRead)
def update_medication(medication_id: int, payload: MedicationUpdate, db: Session = Depends(get_db)):
    medication = db.query(Medication).filter(Medication.id == medication_id).first()
    if not medication:
        raise HTTPException(status_code=404, detail="Medication not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(medication, field, value)
    db.commit()
    db.refresh(medication)
    return medication


@router.delete("/{medication_id}", status_code=204)
def delete_medication(medication_id: int, db: Session = Depends(get_db)):
    medication = db.query(Medication).filter(Medication.id == medication_id).first()
    if not medication:
        raise HTTPException(status_code=404, detail="Medication not found")
    db.delete(medication)
    db.commit()
