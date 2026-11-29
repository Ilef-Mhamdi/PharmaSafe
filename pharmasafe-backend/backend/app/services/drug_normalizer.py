from sqlalchemy.orm import Session

from app.models.drug import Drug, DrugSynonym
from app.services import rxnav
from app.services.brands import resolve_brand


def normalize_term(db: Session, term: str) -> tuple[str, list[Drug]]:
    """
    Resolves free text ("Tylenol", "Doliprane", "amoxicilin") to ingredient Drug rows.
    Returns (match_type, drugs). Order: 1) local brand table, 2) RxNorm (cached in drug_synonyms).
    Raises rxnav.RxNavError if RxNav is needed but unreachable.
    """
    brand_hit = resolve_brand(db, term, _normalize_via_rxnav)
    if brand_hit:
        return brand_hit
    return _normalize_via_rxnav(db, term)


def _has_non_latin_letters(text: str) -> bool:
    """True for Arabic, Cyrillic, Greek, CJK ... (anything beyond Latin + accents)."""
    return any(c.isalpha() and ord(c) > 0x024F for c in text)


def _normalize_via_rxnav(db: Session, term: str) -> tuple[str, list[Drug]]:
    key = " ".join(term.lower().split())

    # RxNorm only understands Latin script. Sending Arabic text returned a confident but WRONG match
    # ("citrate") in testing, so such names are only resolved through the local brand/alias table.
    if _has_non_latin_letters(key):
        return "none", []

    cached = db.query(DrugSynonym).filter(DrugSynonym.term == key).all()
    if cached:
        return cached[0].match_type, [row.drug for row in cached]

    rxcui, match_type = rxnav.find_rxcui(key)
    if rxcui is None:
        return "none", []

    concepts = rxnav.resolve_to_ingredients(rxcui)
    drugs: list[Drug] = []
    for concept in concepts:
        drug = db.query(Drug).filter(Drug.rxcui == concept.rxcui).first()
        if drug is None:
            drug = Drug(rxcui=concept.rxcui, name=concept.name, tty=concept.tty)
            db.add(drug)
            db.flush()
        drugs.append(drug)
        db.add(DrugSynonym(term=key, drug_id=drug.id, match_type=match_type))
        # The official name also resolves to this drug without calling RxNav again.
        canonical = concept.name.lower()
        if canonical != key and not (
            db.query(DrugSynonym)
            .filter(DrugSynonym.term == canonical, DrugSynonym.drug_id == drug.id)
            .first()
        ):
            db.add(DrugSynonym(term=canonical, drug_id=drug.id, match_type="exact"))
    db.commit()
    return (match_type if drugs else "none"), drugs