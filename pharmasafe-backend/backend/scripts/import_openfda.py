"""
Imports the most frequently REPORTED reaction terms from openFDA (FDA Adverse Event Reporting System)
for the ingredients used by the medications in the database.

A report count is a reported association, not confirmed causality. It is not a risk or a frequency.

Usage (from the backend folder, venv active):
    python -m scripts.import_openfda --limit 3              # dry run: nothing is written to the database
    python -m scripts.import_openfda --only metformin       # dry run for one ingredient
    python -m scripts.import_openfda --commit               # write to the database

--commit replaces, for each ingredient found, only its earlier rows with source "import:openfda".
Responses are cached in data/openfda/ (git-ignored). Use --refresh to ask openFDA again.
OPENFDA_API_KEY in .env is optional.
"""
import argparse
import hashlib
import json
import time
from datetime import date, datetime, timezone
from pathlib import Path

import httpx

from scripts.import_dailymed import ingredients_in_scope

URL = "https://api.fda.gov/drug/event.json"
SEARCH_FIELD = "patient.drug.activesubstance.activesubstancename"
COUNT_FIELD = "patient.reaction.reactionmeddrapt.exact"
TOP_TERMS = 20
DELAY_SECONDS = 0.5  # the published limit is 240 requests per minute
CACHE = Path("data/openfda")
SOURCE_NAME = "import:openfda"

requests_sent = 0


def query_for(name: str) -> dict:
    clean = name.replace('"', " ").strip().lower()
    return {"search": f'{SEARCH_FIELD}:"{clean}"', "count": COUNT_FIELD, "limit": TOP_TERMS}


def fetch(name: str, api_key: str, refresh: bool) -> dict:
    """
    The cached or downloaded answer: {"retrieved_at", "last_updated", "results"}.
    openFDA answers 404 NOT_FOUND when nothing matches: that is cached as an empty result.
    The API key is sent as a header, so it never appears in a URL, a cache file or an error message.
    """
    global requests_sent
    params = query_for(name)
    path = CACHE / (hashlib.sha1(json.dumps(params, sort_keys=True).encode()).hexdigest() + ".json")
    if path.exists() and not refresh:
        return json.loads(path.read_text(encoding="utf-8"))

    for attempt in range(1, 4):
        time.sleep(DELAY_SECONDS)
        try:
            requests_sent += 1
            response = httpx.get(URL, params=params, auth=(api_key, "") if api_key else None, timeout=60.0)
            if response.status_code == 404 and response.json().get("error", {}).get("code") == "NOT_FOUND":
                body = {"meta": {}, "results": []}
            else:
                response.raise_for_status()
                body = response.json()
            break
        except (httpx.HTTPError, ValueError):
            if attempt == 3:
                raise
            time.sleep(5 * attempt)  # back off, e.g. after 429 Too Many Requests

    answer = {
        "query": params,
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "last_updated": body.get("meta", {}).get("last_updated"),
        "results": body["results"],
    }
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(answer), encoding="utf-8")
    return answer


def save_events(db, drug_id: int, answer: dict) -> None:
    from app.models.adverse_event import AdverseEvent

    db.query(AdverseEvent).filter(AdverseEvent.drug_id == drug_id, AdverseEvent.source == SOURCE_NAME).delete()
    query = answer["query"]
    notes = (
        f"openFDA drug/event query: search={query['search']} count={query['count']} limit={query['limit']}. "
        f"openFDA data last updated: {answer['last_updated'] or 'not stated'}."
    )
    retrieved_at = datetime.fromisoformat(answer["retrieved_at"])
    for row in answer["results"]:
        db.add(
            AdverseEvent(
                drug_id=drug_id,
                reaction_term=row["term"][:255],
                report_count=int(row["count"]),
                retrieved_at=retrieved_at,
                notes=notes,
                source=SOURCE_NAME,
            )
        )


def save_source(db) -> None:
    from app.models.source import Source

    row = db.query(Source).filter(Source.name == SOURCE_NAME).first() or Source(name=SOURCE_NAME)
    row.description = "Most frequently reported reaction terms per ingredient, from openFDA drug adverse event reports (FAERS)."
    row.url = "https://open.fda.gov/apis/drug/event/"
    row.licence = "CC0 1.0 Universal (openFDA, unless otherwise noted): https://open.fda.gov/license"
    row.retrieved_on = date.today()
    row.notes = (
        "Reported association, not confirmed causality. Reports are voluntary, there is no number of exposed "
        "people, counts are not risks, duplicates and under-reporting are possible. A report can list several "
        "drugs. Matching is by the words of the active substance name, so other spellings or international "
        "names can be missed and a longer substance name containing these words is included."
    )
    db.add(row)


def main() -> None:
    parser = argparse.ArgumentParser(description="Import reported reaction counts from openFDA.")
    parser.add_argument("--commit", action="store_true", help="write to the database (default: dry run)")
    parser.add_argument("--limit", type=int, help="process only the first N ingredients")
    parser.add_argument("--only", action="append", help="process only this ingredient (can be repeated)")
    parser.add_argument("--refresh", action="store_true", help="ignore the download cache")
    args = parser.parse_args()

    import app.models  # noqa: F401  (registers every table)
    from app.core.config import settings
    from app.database import SessionLocal

    db = SessionLocal()
    imported, not_found, failed, rows = [], [], [], 0
    try:
        drugs, _, unmatched = ingredients_in_scope(db)
        print(f"Ingredients in scope: {len(drugs)} | names not linked to an ingredient: {len(unmatched)} {unmatched}")
        if args.only:
            wanted = {n.lower() for n in args.only}
            drugs = [d for d in drugs if d.name.lower() in wanted]
        if args.limit is not None:
            drugs = drugs[: args.limit]

        for number, drug in enumerate(drugs, start=1):
            prefix = f"[{number}/{len(drugs)}] {drug.name}:"
            try:
                answer = fetch(drug.name, settings.openfda_api_key, args.refresh)
            except (httpx.HTTPError, ValueError, KeyError) as exc:
                failed.append(drug.name)
                print(f"{prefix} FAILED ({type(exc).__name__}: {exc})")
                continue
            results = answer["results"]
            if not results:
                not_found.append(drug.name)
                print(f"{prefix} no reports found")
                continue
            imported.append(drug.name)
            rows += len(results)
            top = ", ".join(f"{r['term']} ({r['count']})" for r in results[:3])
            print(f"{prefix} {len(results)} terms; top 3: {top}")
            if args.commit:
                save_events(db, drug.id, answer)

        if args.commit and imported:
            save_source(db)
            db.commit()
    finally:
        db.close()

    print("\n=== Summary ===")
    print(f"Processed: {len(imported) + len(not_found) + len(failed)}")
    print(f"With data: {len(imported)} ({rows} reaction rows)")
    print(f"No reports found: {len(not_found)} {not_found}")
    print(f"Failed: {len(failed)} {failed}")
    print(f"Requests sent to openFDA this run: {requests_sent}")
    print("WRITTEN to the database." if args.commit and imported else "Nothing was written to the database.")


if __name__ == "__main__":
    main()
