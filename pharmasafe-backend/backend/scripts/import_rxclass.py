"""
Fetches drug classes from the public RxClass API (NLM) for the ingredients in our `drugs`
table and stores them in drug_classes / drug_class_members.

Usage (from the backend folder, venv active, internet on; database on):
    python -m scripts.import_rxclass --rxcui 161 6809   # dry run on two ingredients
    python -m scripts.import_rxclass --limit 20         # dry run on the first 20 ingredients
    python -m scripts.import_rxclass                    # dry run on all ingredients
    python -m scripts.import_rxclass --apply            # same, and WRITE to the database

- DRY RUN is the default: nothing is written to PostgreSQL. Only the local cache folder
  data/rxclass/ (git-ignored) is filled.
- Only classes attached to the ingredient itself are kept. RxClass also returns classes of
  combination products and salt forms (e.g. acetaminophen + codeine); those are ignored,
  otherwise acetaminophen would wrongly look like an opioid.
- Kept for now: ATC levels 1-4 and EPC (established pharmacologic class).
- Cached files hold the ingredient's own rows (all types), so the filter can be changed later
  without calling the API again. You can stop with Ctrl+C and run again.
- Running --apply twice gives the same database content (nothing is duplicated).
"""
import argparse
import json
import time
from datetime import date
from pathlib import Path

import httpx
from sqlalchemy import func

from app.database import SessionLocal
from app.models.drug import Drug
from app.models.drug_class import DrugClass, DrugClassMember
from app.models.source import Source

BASE_URL = "https://rxnav.nlm.nih.gov/REST/rxclass"
CACHE_DIR = Path("data/rxclass")
PAUSE_SECONDS = 0.2  # polite: at most about 5 requests per second
TIMEOUT_SECONDS = 30.0
RETRIES = 3
SOURCE_NAME = "import:rxclass"

# (relaSource values accepted, classType, value stored in drug_classes.source)
KEEP = [
    ({"ATC"}, "ATC1-4", "rxclass:ATC"),
    ({"DAILYMED", "FDASPL"}, "EPC", "rxclass:EPC"),
]
TAGS = [tag for _, _, tag in KEEP]


def call_api(rxcui: str) -> dict:
    last_error = None
    for attempt in range(1, RETRIES + 1):
        try:
            response = httpx.get(
                f"{BASE_URL}/class/byRxcui.json", params={"rxcui": rxcui}, timeout=TIMEOUT_SECONDS
            )
            response.raise_for_status()
            return response.json()
        except (httpx.HTTPError, ValueError) as exc:
            last_error = exc
            time.sleep(attempt * 2)
    raise RuntimeError(f"RxClass call failed for rxcui {rxcui}: {last_error}")


def load_rows(rxcui: str) -> tuple[list[dict], bool]:
    """Returns (rows that belong to the ingredient itself, came_from_cache)."""
    cache_file = CACHE_DIR / f"{rxcui}.json"
    if cache_file.exists():
        return json.loads(cache_file.read_text(encoding="utf-8"))["rows"], True

    data = call_api(rxcui)
    items = (data.get("rxclassDrugInfoList") or {}).get("rxclassDrugInfo") or []
    rows, seen = [], set()
    for item in items:
        if (item.get("minConcept") or {}).get("rxcui") != rxcui:
            continue  # class of a combination product or salt form, not of this ingredient
        concept = item.get("rxclassMinConceptItem") or {}
        row = {
            "relaSource": item.get("relaSource"),
            "rela": item.get("rela"),
            "classType": concept.get("classType"),
            "classId": concept.get("classId"),
            "className": concept.get("className"),
        }
        key = tuple(row.values())
        if key not in seen:
            seen.add(key)
            rows.append(row)

    payload = {"rxcui": rxcui, "fetched_on": date.today().isoformat(), "rows": rows}
    cache_file.write_text(json.dumps(payload, indent=1), encoding="utf-8")
    return rows, False


def select_classes(rows: list[dict]) -> dict:
    """(tag, class_id) -> (class_name, class_type), keeping only the class types we want."""
    chosen = {}
    for row in rows:
        for rela_sources, class_type, tag in KEEP:
            if row["relaSource"] in rela_sources and row["classType"] == class_type and row["classId"]:
                chosen[(tag, row["classId"])] = (row["className"], class_type)
    return chosen


def write_to_db(db, pairs: list) -> None:
    source = db.query(Source).filter(Source.name == SOURCE_NAME).one_or_none()
    if source is None:
        db.add(
            Source(
                name=SOURCE_NAME,
                description=(
                    "Pharmacologic classes of RxNorm ingredients (ATC levels 1-4 and FDA EPC) "
                    "via the public RxClass API (NLM)."
                ),
                url="https://rxnav.nlm.nih.gov",
                licence=(
                    "Public NLM API, no key required. The class vocabularies come from third parties "
                    "(ATC: WHO; EPC: FDA); reuse terms not reviewed beyond this academic project."
                ),
                retrieved_on=date.today(),
                notes=(
                    "Imported with scripts/import_rxclass.py. Only classes attached to the ingredient "
                    "itself are kept; classes of combination products are ignored."
                ),
            )
        )
    else:
        source.retrieved_on = date.today()

    existing = {
        (c.source, c.source_class_id): c
        for c in db.query(DrugClass).filter(DrugClass.source.in_(TAGS)).all()
    }
    for _drug, tag, class_id, class_name, class_type in pairs:
        key = (tag, class_id)
        if key in existing:
            existing[key].name = class_name
            existing[key].class_type = class_type
        else:
            new_class = DrugClass(source=tag, source_class_id=class_id, name=class_name, class_type=class_type)
            db.add(new_class)
            existing[key] = new_class
    db.flush()  # gives the new classes their ids

    linked = {
        (m.drug_id, m.drug_class_id)
        for m in db.query(DrugClassMember).filter(DrugClassMember.source.in_(TAGS)).all()
    }
    for drug, tag, class_id, _class_name, _class_type in pairs:
        drug_class = existing[(tag, class_id)]
        if (drug.id, drug_class.id) not in linked:
            db.add(DrugClassMember(drug_id=drug.id, drug_class_id=drug_class.id, source=tag))
            linked.add((drug.id, drug_class.id))
    db.commit()


def main() -> None:
    parser = argparse.ArgumentParser(description="Import RxClass classes for our ingredients.")
    parser.add_argument("--apply", action="store_true", help="write to the database (default: dry run)")
    parser.add_argument("--limit", type=int, default=None, help="only the first N ingredients")
    parser.add_argument("--rxcui", nargs="+", default=None, help="only these ingredient RxCUIs")
    args = parser.parse_args()

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    db = SessionLocal()
    try:
        query = db.query(Drug).order_by(Drug.id)
        if args.rxcui:
            query = query.filter(Drug.rxcui.in_(args.rxcui))
        if args.limit:
            query = query.limit(args.limit)
        drugs = query.all()
        print(f"{len(drugs)} ingredients to check ({'APPLY' if args.apply else 'DRY RUN'}).")

        pairs = []  # (drug, tag, class_id, class_name, class_type)
        stats = {"cached": 0, "fetched": 0, "errors": 0}
        with_tag = {tag: set() for tag in TAGS}
        try:
            for index, drug in enumerate(drugs, start=1):
                try:
                    rows, from_cache = load_rows(drug.rxcui)
                except RuntimeError as exc:
                    stats["errors"] += 1
                    print(f"  ! {exc}")
                    continue
                stats["cached" if from_cache else "fetched"] += 1
                for (tag, class_id), (class_name, class_type) in select_classes(rows).items():
                    pairs.append((drug, tag, class_id, class_name, class_type))
                    with_tag[tag].add(drug.id)
                if not from_cache:
                    time.sleep(PAUSE_SECONDS)
                if index % 100 == 0:
                    print(f"  {index}/{len(drugs)} ingredients processed")
        except KeyboardInterrupt:
            print("Stopped. Cached ingredients are kept; run again to continue. Nothing written.")
            return

        checked = len(drugs) - stats["errors"]
        with_any = len(set().union(*with_tag.values()))
        print(f"\nIngredients checked: {checked} (cache {stats['cached']}, API {stats['fetched']}, errors {stats['errors']})")
        for tag in TAGS:
            distinct = len({p[2] for p in pairs if p[1] == tag})
            print(f"  {tag}: {len(with_tag[tag])} ingredients have a class, {distinct} distinct classes")
        print(f"  with at least one class: {with_any}; with none: {checked - with_any}")
        print(f"Ingredient-class pairs: {len(pairs)}")

        shown = pairs if len(drugs) <= 5 else pairs[:15]
        print("\nExamples:" if shown else "\nNo class found.")
        for drug, tag, class_id, class_name, _class_type in shown:
            print(f"  {drug.name} (rxcui {drug.rxcui}) -> [{tag}] {class_id} {class_name}")

        if args.apply:
            write_to_db(db, pairs)
            print(f"\nWritten. drug_classes now: {db.query(func.count(DrugClass.id)).scalar()}, "
                  f"drug_class_members now: {db.query(func.count()).select_from(DrugClassMember).scalar()}")
        else:
            print("\nDRY RUN: nothing was written to PostgreSQL. Add --apply to write.")
    finally:
        db.close()


if __name__ == "__main__":
    main()