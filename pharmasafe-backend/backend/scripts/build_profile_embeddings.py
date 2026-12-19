"""
Builds the similar-case base (cahier 6.8) from PostgreSQL. Nothing is deleted: every build adds a new
vocabulary version and its vectors.

Usage (from the backend folder, venv active, PostgreSQL on):
    python -m scripts.build_profile_embeddings            # DRY RUN: prints the real numbers, writes nothing
    python -m scripts.build_profile_embeddings --apply    # writes a new vocabulary version and the vectors

Only stored rxnorm codes are used: no RxNav call and no write to the drugs table.
A profile is a bag of ingredients (0/1 slots), NOT a neural embedding.
"""
import argparse

from app.database import SessionLocal
from app.services.similar_cases import build_case_base


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the similar-case base.")
    parser.add_argument("--apply", action="store_true", help="write to the database (default: dry run)")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        summary = build_case_base(db, apply=args.apply)
    finally:
        db.close()

    for key, value in summary.items():
        print(f"{key}: {value}")
    if not args.apply:
        print("DRY RUN: nothing was written. Add --apply to write.")


if __name__ == "__main__":
    main()