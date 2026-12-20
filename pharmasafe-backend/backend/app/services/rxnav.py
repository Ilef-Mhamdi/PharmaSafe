"""
Thin client for the public RxNav REST API (RxNorm), run by the US National Library of Medicine.
No account or key is needed. Docs: https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html
"""
from dataclasses import dataclass

import httpx

BASE_URL = "https://rxnav.nlm.nih.gov/REST"
TIMEOUT_SECONDS = 10.0


class RxNavError(Exception):
    """RxNav could not be reached or returned something unusable."""


@dataclass
class Concept:
    rxcui: str
    name: str
    tty: str


def _get(path: str, params: dict | None = None) -> dict:
    try:
        response = httpx.get(f"{BASE_URL}{path}", params=params, timeout=TIMEOUT_SECONDS)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise RxNavError(str(exc)) from exc


def find_rxcui(term: str) -> tuple[str | None, str]:
    """
    Returns (rxcui, match_type). match_type is "exact", "approximate" or "none".
    First tries an exact/normalized name match, then falls back to RxNav's fuzzy search.
    """
    data = _get("/rxcui.json", {"name": term, "search": 2})
    ids = (data.get("idGroup") or {}).get("rxnormId") or []
    if ids:
        return ids[0], "exact"

    data = _get("/approximateTerm.json", {"term": term, "maxEntries": 3})
    candidates = (data.get("approximateGroup") or {}).get("candidate") or []
    candidates = [c for c in candidates if c.get("rxcui")]
    if candidates:
        best = min(candidates, key=lambda c: int(c.get("rank", 999)))
        return best["rxcui"], "approximate"
    return None, "none"


def get_concept(rxcui: str) -> Concept | None:
    data = _get(f"/rxcui/{rxcui}/properties.json")
    props = data.get("properties") or {}
    if not props.get("rxcui"):
        return None
    return Concept(rxcui=props["rxcui"], name=props.get("name", ""), tty=props.get("tty", ""))


def get_ingredients(rxcui: str) -> list[Concept]:
    """Ingredients (tty=IN) related to any RxNorm concept (brand, clinical drug, multi-ingredient...)."""
    data = _get(f"/rxcui/{rxcui}/related.json", {"tty": "IN"})
    groups = (data.get("relatedGroup") or {}).get("conceptGroup") or []
    result: list[Concept] = []
    for group in groups:
        for item in group.get("conceptProperties") or []:
            result.append(Concept(rxcui=item["rxcui"], name=item.get("name", ""), tty=item.get("tty", "IN")))
    return result


def resolve_to_ingredients(rxcui: str) -> list[Concept]:
    concept = get_concept(rxcui)
    if concept is None:
        return []
    if concept.tty == "IN":
        return [concept]
    ingredients = get_ingredients(rxcui)
    return ingredients or [concept]  # fall back to the concept itself, tty tells the caller what it is

def ndc_status(ndc11: str) -> tuple[str | None, str | None, str]:
    """
    Returns (rxcui, concept name, NDC status) for an 11-digit NDC. Old NDCs (C3PI dates from 2018) may have no
    current rxcui: the most recent concept of their history is used then. (None, None, status) when unknown.
    """
    data = _get("/ndcstatus.json", {"ndc": ndc11})
    status = data.get("ndcStatus") or {}
    rxcui, name = status.get("rxcui") or None, status.get("conceptName") or None
    if not rxcui:
        for entry in status.get("ndcHistory") or []:
            if entry.get("activeRxcui"):
                rxcui = entry["activeRxcui"]
                break
        if rxcui:
            concept = get_concept(rxcui)
            name = concept.name if concept else None
    return rxcui, name, status.get("status") or "UNKNOWN"
