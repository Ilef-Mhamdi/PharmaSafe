"""
Rebuilds the Neo4j knowledge graph from PostgreSQL. PostgreSQL stays the source of truth;
the graph is a read-only copy (see docs/graph_schema.md).

Usage (from the backend folder, venv active; PostgreSQL on, and Neo4j on for --apply):
    python -m scripts.sync_graph                          # DRY RUN: reads PostgreSQL, prints the plan
    python -m scripts.sync_graph --apply                  # writes to Neo4j
    python -m scripts.sync_graph --apply --reset          # first deletes the graph's own nodes, then reloads
    python -m scripts.sync_graph --min-severity moderate  # lighter graph: drops minor and unknown pairs

- Idempotent: everything is written with MERGE on a unique key, so running it twice gives the
  same graph. Use --reset after something was removed from PostgreSQL.
- --reset only deletes nodes labelled Source, Drug, DrugClass, Brand or AdverseEffect (and their relations).
  It never touches PostgreSQL.
- REPORTED_REACTION holds openFDA report counts: a reported association, not confirmed causality.
- Interactions: only rows where both drugs are linked to our drugs table are loaded. Each drug
  pair is stored once; when several rows disagree, the highest severity is kept.
"""
import argparse
from collections import Counter

from sqlalchemy import func

from app.core.config import settings
from app.database import SessionLocal
from app.models.adverse_event import AdverseEvent
from app.models.drug import Drug
from app.models.drug_brand import DrugBrand
from app.models.drug_class import DrugClass, DrugClassMember
from app.models.drug_interaction import DrugInteraction
from app.models.source import Source
from app.services.graph_db import GraphUnavailable, close_driver, get_driver

BATCH = 5000
SEVERITY_RANK = {"unknown": 0, "minor": 1, "moderate": 2, "major": 3}
# Class rows are stored with source "rxclass:ATC" / "rxclass:EPC"; their provenance row is import:rxclass.
PROVENANCE = {"rxclass:ATC": "import:rxclass", "rxclass:EPC": "import:rxclass"}

CONSTRAINTS = [
    "CREATE CONSTRAINT drug_rxcui IF NOT EXISTS FOR (d:Drug) REQUIRE d.rxcui IS UNIQUE",
    "CREATE CONSTRAINT class_uid IF NOT EXISTS FOR (c:DrugClass) REQUIRE c.uid IS UNIQUE",
    "CREATE CONSTRAINT brand_name IF NOT EXISTS FOR (b:Brand) REQUIRE b.name IS UNIQUE",
    "CREATE CONSTRAINT effect_name IF NOT EXISTS FOR (e:AdverseEffect) REQUIRE e.name IS UNIQUE",
    "CREATE CONSTRAINT source_name IF NOT EXISTS FOR (s:Source) REQUIRE s.name IS UNIQUE",
]

RESET_QUERY = """
MATCH (n) WHERE n:Drug OR n:DrugClass OR n:Brand OR n:AdverseEffect OR n:Source
CALL { WITH n DETACH DELETE n } IN TRANSACTIONS OF 5000 ROWS
"""

SOURCE_Q = """
UNWIND $rows AS row
MERGE (s:Source {name: row.name})
SET s.description = row.description, s.url = row.url, s.licence = row.licence,
    s.retrieved_on = row.retrieved_on
"""
DRUG_Q = """
UNWIND $rows AS row
MERGE (d:Drug {rxcui: row.rxcui})
SET d.name = row.name, d.tty = row.tty, d.pg_id = row.pg_id, d.source = row.source
"""
CLASS_Q = """
UNWIND $rows AS row
MERGE (c:DrugClass {uid: row.uid})
SET c.class_id = row.class_id, c.name = row.name, c.class_type = row.class_type, c.source = row.source
"""
BRAND_Q = """
UNWIND $rows AS row
MERGE (b:Brand {name: row.name})
SET b.display_name = row.display_name, b.source = row.source
"""
IN_CLASS_Q = """
UNWIND $rows AS row
MATCH (d:Drug {rxcui: row.rxcui})
MATCH (c:DrugClass {uid: row.uid})
MERGE (d)-[r:IN_CLASS]->(c)
SET r.source = row.source
"""
CONTAINS_Q = """
UNWIND $rows AS row
MATCH (b:Brand {name: row.brand})
MATCH (d:Drug {rxcui: row.rxcui})
MERGE (b)-[r:CONTAINS]->(d)
SET r.source = row.source
"""
INTERACTS_Q = """
UNWIND $rows AS row
MATCH (a:Drug {rxcui: row.a})
MATCH (b:Drug {rxcui: row.b})
MERGE (a)-[r:INTERACTS_WITH]->(b)
SET r.source = 'ddinter', r.severity = row.severity, r.source_rows = row.source_rows
"""
EFFECT_Q = """
UNWIND $rows AS row
MERGE (e:AdverseEffect {name: row.name})
SET e.source = row.source
"""
REPORTED_Q = """
UNWIND $rows AS row
MATCH (d:Drug {rxcui: row.rxcui})
MATCH (e:AdverseEffect {name: row.name})
MERGE (d)-[r:REPORTED_REACTION]->(e)
SET r.report_count = row.report_count, r.source = row.source, r.retrieved_at = row.retrieved_at
"""


def sourced_from_query(label: str, key: str) -> str:
    return f"""
UNWIND $rows AS row
MATCH (n:{label} {{{key}: row.key}})
MATCH (s:Source {{name: row.source}})
MERGE (n)-[r:SOURCED_FROM]->(s)
SET r.source = s.name
"""


def build_data(db, min_rank: int) -> dict:
    report: dict = {}

    drugs = db.query(Drug).order_by(Drug.id).all()
    rxcui_by_id = {d.id: d.rxcui for d in drugs}
    drug_rows = [
        {"rxcui": d.rxcui, "name": d.name, "tty": d.tty, "pg_id": d.id, "source": d.source} for d in drugs
    ]

    sources = db.query(Source).order_by(Source.id).all()
    source_rows = [
        {
            "name": s.name,
            "description": s.description,
            "url": s.url,
            "licence": s.licence,
            "retrieved_on": s.retrieved_on.isoformat() if s.retrieved_on else None,
        }
        for s in sources
    ]
    known_sources = {s.name for s in sources}

    classes = db.query(DrugClass).order_by(DrugClass.id).all()
    uid_by_id = {c.id: f"{c.source}:{c.source_class_id}" for c in classes}
    class_rows = [
        {
            "uid": uid_by_id[c.id],
            "class_id": c.source_class_id,
            "name": c.name,
            "class_type": c.class_type,
            "source": c.source,
        }
        for c in classes
    ]
    members = db.query(DrugClassMember.drug_id, DrugClassMember.drug_class_id, DrugClassMember.source).all()
    in_class_rows = [
        {"rxcui": rxcui_by_id[drug_id], "uid": uid_by_id[class_id], "source": source}
        for drug_id, class_id, source in members
        if drug_id in rxcui_by_id and class_id in uid_by_id
    ]

    # Brands: each ingredient name must match exactly ONE drug (case-insensitive), otherwise it is skipped.
    by_name: dict[str, list] = {}
    for d in drugs:
        by_name.setdefault(d.name.lower(), []).append(d)
    brand_rows, contains_rows, skipped_parts, skipped_brands = [], [], [], []
    for b in db.query(DrugBrand).order_by(DrugBrand.id).all():
        matched = []
        for part in (p.strip().lower() for p in b.ingredients.split(";") if p.strip()):
            found = by_name.get(part, [])
            if len(found) == 1:
                matched.append(found[0])
            else:
                skipped_parts.append(f"{b.brand}: '{part}' ({len(found)} matches)")
        if matched:
            brand_rows.append({"name": b.brand, "display_name": b.display_name, "source": b.source})
            contains_rows.extend({"brand": b.brand, "rxcui": d.rxcui, "source": b.source} for d in matched)
        else:
            skipped_brands.append(b.brand)
    report["skipped_brand_parts"] = skipped_parts
    report["skipped_brands"] = skipped_brands

    # Interactions: one entry per drug pair, highest severity kept.
    total_rows = db.query(func.count(DrugInteraction.id)).scalar() or 0
    pairs: dict[tuple[int, int], list] = {}
    linked_rows = 0
    self_links = 0
    rows = (
        db.query(DrugInteraction.drug_a_id, DrugInteraction.drug_b_id, DrugInteraction.severity)
        .filter(DrugInteraction.drug_a_id.is_not(None), DrugInteraction.drug_b_id.is_not(None))
        .yield_per(10000)
    )
    for a, b, severity in rows:
        linked_rows += 1
        if a == b:
            self_links += 1
            continue
        key = (a, b) if a < b else (b, a)
        sev = severity if severity in SEVERITY_RANK else "unknown"
        entry = pairs.get(key)
        if entry is None:
            pairs[key] = [sev, 1]
        else:
            entry[1] += 1
            if SEVERITY_RANK[sev] > SEVERITY_RANK[entry[0]]:
                entry[0] = sev
    interaction_rows = []
    below_min = 0
    for (a, b), (sev, count) in pairs.items():
        if SEVERITY_RANK[sev] < min_rank:
            below_min += 1
        elif a in rxcui_by_id and b in rxcui_by_id:
            interaction_rows.append(
                {"a": rxcui_by_id[a], "b": rxcui_by_id[b], "severity": sev, "source_rows": count}
            )
    report.update(
        total_rows=total_rows,
        linked_rows=linked_rows,
        unlinked_rows=total_rows - linked_rows,
        self_links=self_links,
        distinct_pairs=len(pairs),
        below_min=below_min,
    )

    # Reported reactions: one node per term, one relationship per (drug, term) with its report count.
    effect_sources: dict[str, str] = {}
    reported_rows = []
    for event in db.query(AdverseEvent).order_by(AdverseEvent.id).all():
        if event.drug_id not in rxcui_by_id:
            continue
        effect_sources[event.reaction_term] = event.source
        reported_rows.append(
            {
                "rxcui": rxcui_by_id[event.drug_id],
                "name": event.reaction_term,
                "report_count": event.report_count,
                "source": event.source,
                "retrieved_at": event.retrieved_at.isoformat() if event.retrieved_at else None,
            }
        )
    effect_rows = [{"name": name, "source": source} for name, source in effect_sources.items()]

    # Provenance links (node -> Source). A node whose source row is missing is reported, not linked.
    sourced = {
        "Drug": [{"key": d["rxcui"], "source": d["source"]} for d in drug_rows],
        "DrugClass": [{"key": c["uid"], "source": PROVENANCE.get(c["source"], c["source"])} for c in class_rows],
        "Brand": [{"key": b["name"], "source": b["source"]} for b in brand_rows],
        "AdverseEffect": [{"key": e["name"], "source": e["source"]} for e in effect_rows],
    }
    missing = 0
    for label, items in sourced.items():
        kept = [i for i in items if i["source"] in known_sources]
        missing += len(items) - len(kept)
        sourced[label] = kept
    report["missing_source_rows"] = missing

    return {
        "sources": source_rows,
        "drugs": drug_rows,
        "classes": class_rows,
        "brands": brand_rows,
        "in_class": in_class_rows,
        "contains": contains_rows,
        "interactions": interaction_rows,
        "effects": effect_rows,
        "reported": reported_rows,
        "sourced": sourced,
        "report": report,
    }


def print_plan(data: dict) -> None:
    r = data["report"]
    sourced_total = sum(len(v) for v in data["sourced"].values())
    by_severity = Counter(row["severity"] for row in data["interactions"])
    print("\nWhat would be loaded into Neo4j:")
    print(f"  Source nodes:      {len(data['sources'])}")
    print(f"  Drug nodes:        {len(data['drugs'])}")
    print(f"  DrugClass nodes:   {len(data['classes'])}")
    print(f"  Brand nodes:       {len(data['brands'])}")
    print(f"  AdverseEffect:     {len(data['effects'])}")
    print(f"  REPORTED_REACTION: {len(data['reported'])}")
    print(f"  IN_CLASS:          {len(data['in_class'])}")
    print(f"  CONTAINS:          {len(data['contains'])}")
    print(f"  INTERACTS_WITH:    {len(data['interactions'])}")
    for severity in ("major", "moderate", "minor", "unknown"):
        print(f"      {severity:9s} {by_severity.get(severity, 0)}")
    print(f"  SOURCED_FROM:      {sourced_total}")

    print("\nInteraction rows in PostgreSQL:")
    print(f"  total rows:                      {r['total_rows']}")
    print(f"  rows with both drugs linked:     {r['linked_rows']}")
    print(f"  rows not loaded (not linked):    {r['unlinked_rows']}")
    print(f"  rows linking a drug to itself:   {r['self_links']} (skipped)")
    print(f"  distinct drug pairs:             {r['distinct_pairs']} (includes pairs below --min-severity)")
    print(f"  pairs dropped by --min-severity: {r['below_min']}")
    if r["skipped_brand_parts"]:
        print(f"\nBrand ingredients not matched to exactly one drug: {r['skipped_brand_parts']}")
    if r["skipped_brands"]:
        print(f"Brands skipped (no ingredient matched): {r['skipped_brands']}")
    if r["missing_source_rows"]:
        print(f"Nodes without a row in the sources table (no SOURCED_FROM): {r['missing_source_rows']}")


def run_batches(session, query: str, rows: list, label: str) -> None:
    for start in range(0, len(rows), BATCH):
        batch = rows[start : start + BATCH]
        session.execute_write(lambda tx, b=batch: tx.run(query, rows=b).consume())
    print(f"  {label}: {len(rows)}")


def write_graph(data: dict, reset: bool) -> None:
    driver = get_driver()
    driver.verify_connectivity()
    with driver.session(database=settings.neo4j_database) as session:
        if reset:
            session.run(RESET_QUERY).consume()
            print("Reset: the graph's own nodes were deleted.")
        for statement in CONSTRAINTS:
            session.run(statement).consume()
        print("Writing to Neo4j:")
        run_batches(session, SOURCE_Q, data["sources"], "Source nodes")
        run_batches(session, DRUG_Q, data["drugs"], "Drug nodes")
        run_batches(session, CLASS_Q, data["classes"], "DrugClass nodes")
        run_batches(session, BRAND_Q, data["brands"], "Brand nodes")
        run_batches(session, EFFECT_Q, data["effects"], "AdverseEffect nodes")
        run_batches(session, REPORTED_Q, data["reported"], "REPORTED_REACTION")
        run_batches(session, IN_CLASS_Q, data["in_class"], "IN_CLASS")
        run_batches(session, CONTAINS_Q, data["contains"], "CONTAINS")
        run_batches(session, INTERACTS_Q, data["interactions"], "INTERACTS_WITH")
        keys = {"Drug": "rxcui", "DrugClass": "uid", "Brand": "name", "AdverseEffect": "name"}
        for label, items in data["sourced"].items():
            run_batches(session, sourced_from_query(label, keys[label]), items, f"SOURCED_FROM ({label})")

        print("\nCounts now in Neo4j:")
        for record in session.run("MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS n ORDER BY label"):
            print(f"  nodes {record['label']}: {record['n']}")
        for record in session.run("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n ORDER BY type"):
            print(f"  relationships {record['type']}: {record['n']}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Rebuild the Neo4j knowledge graph from PostgreSQL.")
    parser.add_argument("--apply", action="store_true", help="write to Neo4j (default: dry run)")
    parser.add_argument("--reset", action="store_true", help="with --apply: delete the graph's own nodes first")
    parser.add_argument(
        "--min-severity",
        choices=list(SEVERITY_RANK),
        default="unknown",
        help="load only interaction pairs at or above this severity (default: all)",
    )
    args = parser.parse_args()
    if args.reset and not args.apply:
        raise SystemExit("--reset only makes sense together with --apply")

    db = SessionLocal()
    try:
        data = build_data(db, SEVERITY_RANK[args.min_severity])
    finally:
        db.close()
    print_plan(data)

    if not args.apply:
        print("\nDRY RUN: nothing was written to Neo4j. Add --apply to write.")
        return
    try:
        write_graph(data, args.reset)
    except GraphUnavailable as exc:
        raise SystemExit(f"Neo4j is not configured: {exc}")
    finally:
        close_driver()


if __name__ == "__main__":
    main()