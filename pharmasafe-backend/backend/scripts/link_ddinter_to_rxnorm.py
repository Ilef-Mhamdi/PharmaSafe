"""
Links the drug names in drug_interactions to our RxNorm-based `drugs` table, so interactions
can be matched to a patient's medications whatever name the pharmacist typed.

Usage (from the backend folder, venv active, database + internet on):
    python -m scripts.link_ddinter_to_rxnorm

- Only EXACT RxNorm matches that resolve to exactly ONE ingredient are linked automatically.
  Approximate matches and combination products are left unlinked and listed in
  data/ddinter_unlinked.csv for you to review (a wrong automatic link is worse than none).
- It can take a while (one or more RxNav calls per distinct name). You can stop it with
  Ctrl+C and run it again: finished names are skipped and cached names are instant.
"""
import csv
import time
from pathlib import Path

from sqlalchemy import func, update

from app.database import SessionLocal
from app.models.drug_interaction import DrugInteraction
from app.services import rxnav
from app.services.drug_normalizer import normalize_term

PAUSE_SECONDS = 0.1  # be polite to the public API
RETRIES = 3
COMMIT_EVERY = 25
REPORT_PATH = Path("data/ddinter_unlinked.csv")


def distinct_unlinked_names(db) -> list[str]:
    a = db.query(DrugInteraction.drug_a_name).filter(DrugInteraction.drug_a_id.is_(None)).distinct()
    b = db.query(DrugInteraction.drug_b_name).filter(DrugInteraction.drug_b_id.is_(None)).distinct()
    return sorted({row[0] for row in a.all()} | {row[0] for row in b.all()})


def resolve(db, name: str):
    for attempt in range(1, RETRIES + 1):
        try:
            return normalize_term(db, name)
        except rxnav.RxNavError:
            time.sleep(attempt * 2)
    return "error", []


def main() -> None:
    db = SessionLocal()
    names = distinct_unlinked_names(db)
    print(f"{len(names)} distinct drug names still to link.")
    linked, unlinked_rows = 0, []

    try:
        for index, name in enumerate(names, start=1):
            match_type, drugs = resolve(db, name)
            if match_type == "exact" and len(drugs) == 1:
                drug_id = drugs[0].id
                db.execute(
                    update(DrugInteraction).where(DrugInteraction.drug_a_name == name).values(drug_a_id=drug_id)
                )
                db.execute(
                    update(DrugInteraction).where(DrugInteraction.drug_b_name == name).values(drug_b_id=drug_id)
                )
                linked += 1
            else:
                reason = match_type if match_type != "exact" else "combination (several ingredients)"
                unlinked_rows.append((name, reason, "; ".join(d.name for d in drugs)))
            if index % COMMIT_EVERY == 0:
                db.commit()
                print(f"  {index}/{len(names)} processed, {linked} linked")
            time.sleep(PAUSE_SECONDS)
        db.commit()
    except KeyboardInterrupt:
        db.commit()
        print("Stopped. Progress is saved; run the script again to continue.")
    finally:
        total = db.query(func.count(DrugInteraction.id)).scalar()
        both = (
            db.query(func.count(DrugInteraction.id))
            .filter(DrugInteraction.drug_a_id.isnot(None), DrugInteraction.drug_b_id.isnot(None))
            .scalar()
        )
        db.close()

    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with REPORT_PATH.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(["name", "reason", "rxnorm_candidates"])
        writer.writerows(unlinked_rows)

    print(f"\nLinked {linked} names; {len(unlinked_rows)} left unlinked (see {REPORT_PATH}).")
    print(f"Interactions with BOTH drugs linked: {both} of {total} ({100 * both / max(total, 1):.1f}%).")


if __name__ == "__main__":
    main()