from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.prescription import Prescription, PrescriptionItem
from app.schemas.prescription import (
    PrescriptionCreate,
    PrescriptionItemCreate,
    PrescriptionItemRead,
    PrescriptionItemUpdate,
    PrescriptionRead,
    PrescriptionUpdate,
)

router = APIRouter(prefix="/prescriptions", tags=["prescriptions"])


@router.get("/", response_model=list[PrescriptionRead])
def list_prescriptions(patient_id: int | None = None, skip: int = 0, limit: int = 50, db: Session = Depends(get_db)):
    query = db.query(Prescription)
    if patient_id is not None:
        query = query.filter(Prescription.patient_id == patient_id)
    return query.order_by(Prescription.issued_date.desc()).offset(skip).limit(limit).all()


@router.post("/", response_model=PrescriptionRead, status_code=201)
def create_prescription(payload: PrescriptionCreate, db: Session = Depends(get_db)):
    prescription = Prescription(**payload.model_dump())
    db.add(prescription)
    db.commit()
    db.refresh(prescription)
    return prescription


@router.get("/{prescription_id}", response_model=PrescriptionRead)
def get_prescription(prescription_id: int, db: Session = Depends(get_db)):
    prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    return prescription


@router.patch("/{prescription_id}", response_model=PrescriptionRead)
def update_prescription(prescription_id: int, payload: PrescriptionUpdate, db: Session = Depends(get_db)):
    """
    Typically used to move a prescription from draft -> confirmed once a
    pharmacist has reviewed and corrected the OCR-extracted fields.
    """
    prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(prescription, field, value)
    db.commit()
    db.refresh(prescription)
    return prescription


@router.delete("/{prescription_id}", status_code=204)
def delete_prescription(prescription_id: int, db: Session = Depends(get_db)):
    prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    db.delete(prescription)
    db.commit()


# ---- Prescription items (medication lines within a prescription) ----

@router.post("/{prescription_id}/items", response_model=PrescriptionItemRead, status_code=201)
def add_prescription_item(prescription_id: int, payload: PrescriptionItemCreate, db: Session = Depends(get_db)):
    prescription = db.query(Prescription).filter(Prescription.id == prescription_id).first()
    if not prescription:
        raise HTTPException(status_code=404, detail="Prescription not found")
    item = PrescriptionItem(prescription_id=prescription_id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/items/{item_id}", response_model=PrescriptionItemRead)
def update_prescription_item(item_id: int, payload: PrescriptionItemUpdate, db: Session = Depends(get_db)):
    """Used by the pharmacist to correct an OCR-extracted field before confirming."""
    item = db.query(PrescriptionItem).filter(PrescriptionItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Prescription item not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/items/{item_id}", status_code=204)
def delete_prescription_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(PrescriptionItem).filter(PrescriptionItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Prescription item not found")
    db.delete(item)
    db.commit()
