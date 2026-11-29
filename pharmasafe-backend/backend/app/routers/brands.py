from app.core.deps import require_roles
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.drug_brand import DrugBrand
from app.schemas.brand import BrandCheck, BrandCreate, BrandRead
from app.services import rxnav
from app.services.brands import normalize_brand_key, split_ingredients
from app.services.drug_normalizer import _normalize_via_rxnav

router = APIRouter(prefix="/brands", tags=["brands"])


@router.get("/", response_model=list[BrandRead])
def list_brands(q: str | None = None, skip: int = 0, limit: int = 200, db: Session = Depends(get_db)):
    query = db.query(DrugBrand)
    if q:
        query = query.filter(DrugBrand.brand.ilike(f"%{normalize_brand_key(q)}%"))
    return query.order_by(DrugBrand.brand).offset(skip).limit(limit).all()


@router.post("/", response_model=BrandRead, status_code=201, dependencies=[Depends(require_roles("administrator", "pharmacist"))])
def create_brand(payload: BrandCreate, db: Session = Depends(get_db)):
    key = normalize_brand_key(payload.display_name)
    if db.query(DrugBrand).filter(DrugBrand.brand == key).first():
        raise HTTPException(status_code=409, detail="This brand already exists")
    brand = DrugBrand(
        brand=key,
        display_name=payload.display_name.strip(),
        ingredients=";".join(split_ingredients(payload.ingredients)),
        notes=payload.notes,
        source="local_mapping",
    )
    db.add(brand)
    db.commit()
    db.refresh(brand)
    return brand


@router.delete("/{brand_id}", status_code=204, dependencies=[Depends(require_roles("administrator"))])
def delete_brand(brand_id: int, db: Session = Depends(get_db)):
    brand = db.query(DrugBrand).filter(DrugBrand.id == brand_id).first()
    if not brand:
        raise HTTPException(status_code=404, detail="Brand not found")
    db.delete(brand)
    db.commit()


@router.post("/check", response_model=BrandCheck)
def check_ingredients(payload: BrandCreate, db: Session = Depends(get_db)):
    """Before saving a brand: does RxNorm recognise each ingredient exactly?"""
    resolved, unresolved = [], []
    for name in split_ingredients(payload.ingredients):
        try:
            match_type, drugs = _normalize_via_rxnav(db, name)
        except rxnav.RxNavError as exc:
            raise HTTPException(status_code=502, detail="RxNorm service unavailable") from exc
        if match_type == "exact" and drugs:
            resolved.extend(d.name for d in drugs)
        else:
            unresolved.append(name)
    return BrandCheck(ok=not unresolved, resolved=resolved, unresolved=unresolved)