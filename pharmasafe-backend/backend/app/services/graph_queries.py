"""
Read-only queries on the Neo4j knowledge graph (see docs/graph_schema.md).
Every value goes in as a Cypher parameter; nothing from a request is pasted into a query,
except the hop limit, which is an integer already validated by the router.
"""
from app.core.config import settings
from app.services.graph_db import get_driver

SEVERITIES = ("major", "moderate", "minor", "unknown")

GRAPH_NOTE = "Relations come from the listed sources; potential interactions need pharmacist verification."
PATH_NOTE = (
    "A path is an exploration aid built from listed relations. It says nothing about the first and "
    "the last drug taken together: only a direct relation between two drugs is a listed potential "
    "interaction. Pharmacist verification is recommended."
)

_SEVERITY_ORDER = "CASE r.severity WHEN 'major' THEN 0 WHEN 'moderate' THEN 1 WHEN 'minor' THEN 2 ELSE 3 END"


def severity_text(severity: str) -> str:
    if severity == "unknown":
        return "severity not specified by the source"
    return f"{severity}, as labelled by the source"


def _run(query: str, **params) -> list[dict]:
    with get_driver().session(database=settings.neo4j_database, default_access_mode="READ") as session:
        return session.run(query, params).data()


def graph_status() -> dict:
    nodes = _run("MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS n ORDER BY label")
    rels = _run("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n ORDER BY type")
    return {
        "nodes": {row["label"]: row["n"] for row in nodes},
        "relationships": {row["type"]: row["n"] for row in rels},
    }


def get_drug(rxcui: str) -> dict | None:
    rows = _run(
        "MATCH (d:Drug {rxcui: $rxcui}) RETURN d.rxcui AS rxcui, d.name AS name, d.tty AS tty, d.source AS source",
        rxcui=rxcui,
    )
    return rows[0] if rows else None


def search_drugs(text: str, limit: int) -> list[dict]:
    """Ingredients whose name contains the text, plus ingredients reached through a brand name."""
    text = text.strip().lower()
    by_name = _run(
        "MATCH (d:Drug) WHERE toLower(d.name) CONTAINS $text "
        "RETURN d.rxcui AS rxcui, d.name AS name ORDER BY d.name LIMIT $limit",
        text=text,
        limit=limit,
    )
    by_brand = _run(
        "MATCH (b:Brand)-[:CONTAINS]->(d:Drug) "
        "WHERE toLower(b.name) CONTAINS $text OR toLower(b.display_name) CONTAINS $text "
        "RETURN d.rxcui AS rxcui, d.name AS name, collect(DISTINCT b.display_name) AS brands "
        "ORDER BY d.name LIMIT $limit",
        text=text,
        limit=limit,
    )
    merged: dict[str, dict] = {}
    for row in by_name:
        merged[row["rxcui"]] = {"rxcui": row["rxcui"], "name": row["name"], "matched_brands": []}
    for row in by_brand:
        item = merged.setdefault(row["rxcui"], {"rxcui": row["rxcui"], "name": row["name"], "matched_brands": []})
        item["matched_brands"] = row["brands"]
    return sorted(merged.values(), key=lambda i: i["name"])[:limit]


def interaction_counts(rxcui: str) -> dict[str, int]:
    rows = _run(
        "MATCH (:Drug {rxcui: $rxcui})-[r:INTERACTS_WITH]-(:Drug) RETURN r.severity AS severity, count(*) AS n",
        rxcui=rxcui,
    )
    counts = {s: 0 for s in SEVERITIES}
    for row in rows:
        counts[row["severity"] if row["severity"] in counts else "unknown"] += row["n"]
    return counts


def neighbours(rxcui: str, severities: list[str], limit: int) -> list[dict]:
    rows = _run(
        "MATCH (:Drug {rxcui: $rxcui})-[r:INTERACTS_WITH]-(o:Drug) WHERE r.severity IN $severities "
        "RETURN o.rxcui AS rxcui, o.name AS name, r.severity AS severity, r.source AS source, "
        f"r.source_rows AS source_rows ORDER BY {_SEVERITY_ORDER}, o.name LIMIT $limit",
        rxcui=rxcui,
        severities=severities,
        limit=limit,
    )
    for row in rows:
        row["severity_text"] = severity_text(row["severity"])
    return rows


def brands_of(rxcui: str) -> list[dict]:
    return _run(
        "MATCH (b:Brand)-[r:CONTAINS]->(:Drug {rxcui: $rxcui}) "
        "RETURN b.display_name AS display_name, b.name AS name, r.source AS source ORDER BY b.display_name",
        rxcui=rxcui,
    )


def classes_of(rxcui: str) -> list[dict]:
    return _run(
        "MATCH (:Drug {rxcui: $rxcui})-[r:IN_CLASS]->(c:DrugClass) "
        "RETURN c.class_id AS class_id, c.name AS name, c.class_type AS class_type, r.source AS source "
        "ORDER BY c.class_type, c.name",
        rxcui=rxcui,
    )


def direct_interaction(a: str, b: str) -> dict | None:
    rows = _run(
        "MATCH (:Drug {rxcui: $a})-[r:INTERACTS_WITH]-(:Drug {rxcui: $b}) "
        "RETURN r.severity AS severity, r.source AS source, r.source_rows AS source_rows LIMIT 1",
        a=a,
        b=b,
    )
    if not rows:
        return None
    rows[0]["severity_text"] = severity_text(rows[0]["severity"])
    return rows[0]


def shared_classes(a: str, b: str) -> list[dict]:
    return _run(
        "MATCH (:Drug {rxcui: $a})-[ra:IN_CLASS]->(c:DrugClass)<-[:IN_CLASS]-(:Drug {rxcui: $b}) "
        "RETURN c.class_id AS class_id, c.name AS name, c.class_type AS class_type, ra.source AS source "
        "ORDER BY c.class_type, c.name",
        a=a,
        b=b,
    )


def shortest_path(a: str, b: str, severities: list[str], max_hops: int) -> dict | None:
    """Shortest chain of listed interactions between two drugs, using only the chosen severities."""
    hops = int(max_hops)  # integer, validated by the router; Cypher does not accept a parameter here
    rows = _run(
        "MATCH (a:Drug {rxcui: $a}), (b:Drug {rxcui: $b}) "
        f"MATCH p = shortestPath((a)-[:INTERACTS_WITH*..{hops}]-(b)) "
        "WHERE all(r IN relationships(p) WHERE r.severity IN $severities) "
        "RETURN [n IN nodes(p) | {rxcui: n.rxcui, name: n.name}] AS drugs, "
        "[r IN relationships(p) | {severity: r.severity, source: r.source}] AS relations LIMIT 1",
        a=a,
        b=b,
        severities=severities,
    )
    if not rows:
        return None
    for relation in rows[0]["relations"]:
        relation["severity_text"] = severity_text(relation["severity"])
    return rows[0]