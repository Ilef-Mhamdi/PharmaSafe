"""
Removes cached non-Latin (e.g. Arabic) entries from drug_synonyms.
Earlier versions sent Arabic text to RxNorm, which answered with a wrong drug ("citrate") that was then cached.

Run once from the backend folder (venv active, Docker running):
    python -m scripts.clean_synonyms
"""
from app.database import SessionLocal
import app.models  # noqa: F401
from app.models.drug import DrugSynonym


def main() -> None:
    db = SessionLocal()
    try:
        bad = [r for r in db.query(DrugSynonym).all() if any(c.isalpha() and ord(c) > 0x24F for c in r.term)]
        for row in bad:
            db.delete(row)
        db.commit()
        print(f"Removed {len(bad)} cached non-Latin synonym(s)")
    finally:
        db.close()


if __name__ == "__main__":
    main()