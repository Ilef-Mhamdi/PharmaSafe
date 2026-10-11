from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.allergy import Allergy
from app.schemas.allergy import AllergyCreate, AllergyRead

router = APIRouter(prefix="/allergies", tags=["allergies"])


@router.get("/", response_model=list[AllergyRead])
def list_allergies(patient_id: int | None = None, db: Session = Depends(get_db)):
    query = db.query(Allergy)
    if patient_id is not None:
        query = query.filter(Allergy.patient_id == patient_id)
    return query.all()


@router.post("/", response_model=AllergyRead, status_code=201)
def create_allergy(payload: AllergyCreate, db: Session = Depends(get_db)):
    allergy = Allergy(**payload.model_dump())
    db.add(allergy)
    db.commit()
    db.refresh(allergy)
    return allergy


@router.delete("/{allergy_id}", status_code=204)
def delete_allergy(allergy_id: int, db: Session = Depends(get_db)):
    allergy = db.query(Allergy).filter(Allergy.id == allergy_id).first()
    if not allergy:
        raise HTTPException(status_code=404, detail="Allergy not found")
    db.delete(allergy)
    db.commit()
