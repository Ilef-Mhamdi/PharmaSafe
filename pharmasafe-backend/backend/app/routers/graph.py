from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from neo4j.exceptions import AuthError, ServiceUnavailable, SessionExpired

from app.schemas.graph import (
    DrugSearchResult,
    GraphStatus,
    NeighboursResult,
    PathResult,
    ProfileResult,
    RelationResult,
)
from app.services import graph_queries as gq
from app.services.graph_db import GraphUnavailable

router = APIRouter(prefix="/graph", tags=["knowledge graph"])

RxcuiPath = Annotated[str, Path(pattern=r"^\d{1,20}$", description="RxNorm ingredient id (rxcui)")]
RxcuiQuery = Annotated[str, Query(pattern=r"^\d{1,20}$", description="RxNorm ingredient id (rxcui)")]
SeverityQuery = Annotated[
    list[str] | None,
    Query(description="major, moderate, minor or unknown; repeat the parameter for several. Default: major"),
]


def _graph(fn, *args, **kwargs):
    """Calls a graph query and turns 'Neo4j is down' into a clear 503."""
    try:
        return fn(*args, **kwargs)
    except (GraphUnavailable, ServiceUnavailable, SessionExpired, AuthError):
        raise HTTPException(
            status_code=503,
            detail="The knowledge graph (Neo4j) is not available. Ask an administrator to check it.",
        )


def _severities(values: list[str] | None) -> list[str]:
    cleaned = [v.strip().lower() for v in (values or ["major"])]
    bad = [v for v in cleaned if v not in gq.SEVERITIES]
    if bad:
        raise HTTPException(status_code=422, detail=f"Unknown severity {bad}. Allowed: {list(gq.SEVERITIES)}")
    return cleaned


def _drug_or_404(rxcui: str) -> dict:
    drug = _graph(gq.get_drug, rxcui)
    if drug is None:
        raise HTTPException(status_code=404, detail="This drug is not in the knowledge graph.")
    return drug


@router.get("/status", response_model=GraphStatus)
def status():
    data = _graph(gq.graph_status)
    return GraphStatus(
        **data,
        source_of_truth="PostgreSQL. The graph is a copy rebuilt by scripts/sync_graph.py.",
        note=gq.GRAPH_NOTE,
    )


@router.get("/drugs/search", response_model=DrugSearchResult)
def search(q: Annotated[str, Query(min_length=2, max_length=60)], limit: Annotated[int, Query(ge=1, le=50)] = 20):
    """Finds ingredients by name, or through a local brand name."""
    return DrugSearchResult(query=q, results=_graph(gq.search_drugs, q, limit), note=gq.GRAPH_NOTE)


@router.get("/drugs/{rxcui}/neighbours", response_model=NeighboursResult)
def drug_neighbours(
    rxcui: RxcuiPath,
    severity: SeverityQuery = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    """Drugs with a potential interaction listed in the sources (major first)."""
    severities = _severities(severity)
    drug = _drug_or_404(rxcui)
    counts = _graph(gq.interaction_counts, rxcui)
    items = _graph(gq.neighbours, rxcui, severities, limit)
    matching = sum(counts[s] for s in severities)
    return NeighboursResult(
        drug={"rxcui": drug["rxcui"], "name": drug["name"]},
        severities_shown=severities,
        counts_by_severity=counts,
        matching=matching,
        shown=len(items),
        truncated=matching > len(items),
        neighbours=items,
        note=gq.GRAPH_NOTE,
    )


@router.get("/drugs/{rxcui}/profile", response_model=ProfileResult)
def drug_profile(rxcui: RxcuiPath):
    """Ingredient, then its local brand names and its classes."""
    drug = _drug_or_404(rxcui)
    return ProfileResult(
        drug={"rxcui": drug["rxcui"], "name": drug["name"]},
        brands=_graph(gq.brands_of, rxcui),
        classes=_graph(gq.classes_of, rxcui),
        counts_by_severity=_graph(gq.interaction_counts, rxcui),
        note=gq.GRAPH_NOTE,
    )


@router.get("/relation", response_model=RelationResult)
def relation(a: RxcuiQuery, b: RxcuiQuery):
    """Is a potential interaction listed between two drugs, and which classes do they share?"""
    if a == b:
        raise HTTPException(status_code=422, detail="Choose two different drugs.")
    drug_a, drug_b = _drug_or_404(a), _drug_or_404(b)
    direct = _graph(gq.direct_interaction, a, b)
    message = (
        "Potential interaction listed in the source. Pharmacist verification is recommended."
        if direct
        else "No direct interaction is listed for this pair in the graph sources. "
        "This does not mean that none exists; pharmacist verification is recommended."
    )
    return RelationResult(
        drug_a={"rxcui": drug_a["rxcui"], "name": drug_a["name"]},
        drug_b={"rxcui": drug_b["rxcui"], "name": drug_b["name"]},
        direct_interaction=direct,
        shared_classes=_graph(gq.shared_classes, a, b),
        message=message,
        note=gq.GRAPH_NOTE,
    )


@router.get("/path", response_model=PathResult)
def path(
    start: RxcuiQuery,
    end: RxcuiQuery,
    severity: SeverityQuery = None,
    max_hops: Annotated[int, Query(ge=1, le=3)] = 2,
):
    """Shortest chain of listed interactions between two drugs (an exploration aid only)."""
    if start == end:
        raise HTTPException(status_code=422, detail="Choose two different drugs.")
    severities = _severities(severity)
    drug_start, drug_end = _drug_or_404(start), _drug_or_404(end)
    found = _graph(gq.shortest_path, start, end, severities, max_hops)
    base = dict(
        start={"rxcui": drug_start["rxcui"], "name": drug_start["name"]},
        end={"rxcui": drug_end["rxcui"], "name": drug_end["name"]},
        max_hops=max_hops,
        severities_used=severities,
        note=gq.PATH_NOTE,
    )
    if found is None:
        return PathResult(
            **base,
            found=False,
            message=f"No chain of at most {max_hops} step(s) was found with the selected severities. "
            "This says nothing about the safety of the two drugs.",
        )
    return PathResult(
        **base,
        found=True,
        hops=len(found["relations"]),
        drugs=found["drugs"],
        relations=found["relations"],
        message="Chain of listed relations found. It is an exploration aid, not a clinical conclusion.",
    )