from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.drug import Drug, DrugSynonym
from app.schemas.drug import DrugRead, NormalizeRequest, NormalizeResult
from app.services import rxnav
from app.services.drug_normalizer import normalize_term

router = APIRouter(prefix="/drugs", tags=["drugs"])


@router.post("/normalize", response_model=NormalizeResult)
def normalize(payload: NormalizeRequest, db: Session = Depends(get_db)):
    try:
        match_type, drugs = normalize_term(db, payload.term)
    except rxnav.RxNavError:
        raise HTTPException(status_code=502, detail="The drug database (RxNav) could not be reached. Try again later.")
    return NormalizeResult(
        query=payload.term,
        match_type=match_type,
        needs_review=match_type != "exact",
        drugs=drugs,
    )


@router.get("/", response_model=list[DrugRead])
def search_known_drugs(q: str = "", skip: int = 0, limit: int = 20, db: Session = Depends(get_db)):
    """Search drugs already known locally (by name or any synonym). No call to RxNav."""
    query = db.query(Drug)
    if q.strip():
        like = f"%{q.strip().lower()}%"
        query = query.filter(Drug.synonyms.any(DrugSynonym.term.like(like)))
    return query.order_by(Drug.name, Drug.id).offset(max(skip, 0)).limit(min(limit, 100)).all()