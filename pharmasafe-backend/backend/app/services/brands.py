import unicodedata

from sqlalchemy.orm import Session

from app.models.drug import Drug
from app.models.drug_brand import DrugBrand


# Arabic spelling variants that mean the same letter: hamza forms of alef, alef maqsura, ta marbuta, tatweel.
_ARABIC_FOLD = str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ـ": None})


def normalize_brand_key(text: str) -> str:
    """'Aspégic  ' -> 'aspegic' (lowercase, accents/diacritics removed, Arabic spellings folded, spaces collapsed)."""
    no_accents = "".join(c for c in unicodedata.normalize("NFKD", text or "") if not unicodedata.combining(c))
    return " ".join(no_accents.lower().translate(_ARABIC_FOLD).split())


def split_ingredients(value: str) -> list[str]:
    return [p.strip() for p in (value or "").split(";") if p.strip()]


# Characters an OCR engine or a hurried typist often swaps for letters: "D0liprane" -> "doliprane".
_DIGIT_TO_LETTERS = {"0": ["o"], "1": ["l", "i"], "3": ["e"], "5": ["s"]}


def _ocr_variants(key: str) -> list[str]:
    """Keys obtained by replacing look-alike digits with letters (at most 2 digits, to stay safe)."""
    digits = [c for c in key if c in _DIGIT_TO_LETTERS]
    if not digits or len(digits) > 2 or sum(c.isalpha() for c in key) < 3:
        return []
    variants = [key]
    for digit, letters in _DIGIT_TO_LETTERS.items():
        if digit in key:
            variants = [v.replace(digit, letter) for v in variants for letter in letters]
    return [v for v in dict.fromkeys(variants) if v != key]


def resolve_brand(db: Session, term: str, resolve_ingredient) -> tuple[str, list[Drug]] | None:
    """
    If `term` is a known local brand, returns ("exact", ingredient Drug rows).
    A term that only matches after fixing look-alike digits (D0liprane) returns "approximate".
    `resolve_ingredient(db, name) -> (match_type, drugs)` must resolve a plain ingredient name via RxNorm.
    Returns None when the term is not a brand OR when ANY ingredient cannot be confirmed exactly
    (we never return half of a combination drug).
    """
    key = normalize_brand_key(term)
    match_type = "exact"
    brand = db.query(DrugBrand).filter(DrugBrand.brand == key).first()
    if brand is None:
        for variant in _ocr_variants(key):
            brand = db.query(DrugBrand).filter(DrugBrand.brand == variant).first()
            if brand is not None:
                match_type = "approximate"
                break
    if brand is None:
        return None
    drugs: list[Drug] = []
    for name in split_ingredients(brand.ingredients):
        ingredient_match, found = resolve_ingredient(db, name)
        if ingredient_match != "exact" or not found:
            return None
        for d in found:
            if d.id not in {x.id for x in drugs}:
                drugs.append(d)
    return (match_type, drugs) if drugs else None