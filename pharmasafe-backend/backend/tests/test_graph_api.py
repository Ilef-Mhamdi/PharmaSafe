"""
Tests for the knowledge graph API (/graph/...), on the throwaway database (see conftest.py).

Real: FastAPI app, login, JWT tokens, role checks, request validation, response models.
Fake: the graph queries (a small in-memory graph below). The real Neo4j is never opened:
an automatic guard makes any test that reaches it fail.
Drug names and codes used here are test fixtures, not clinical data.
"""
import pytest
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.main import app
from app.models.user import User
from app.services import graph_queries as gq
from app.services.graph_db import GraphUnavailable

PASSWORD = "Test-password-123"

DRUGS = {
    "100": {"rxcui": "100", "name": "test drug a", "tty": "IN", "source": "import:rxnorm"},
    "200": {"rxcui": "200", "name": "test drug b", "tty": "IN", "source": "import:rxnorm"},
    "300": {"rxcui": "300", "name": "test drug c", "tty": "IN", "source": "import:rxnorm"},
}

# Partners of test drug a: 2 major, 3 moderate, 1 unknown.
NEIGHBOURS_OF_100 = [
    {"rxcui": "200", "name": "test drug b", "severity": "major", "source": "ddinter", "source_rows": 1},
    {"rxcui": "300", "name": "test drug c", "severity": "major", "source": "ddinter", "source_rows": 1},
    {"rxcui": "500", "name": "test drug e", "severity": "moderate", "source": "ddinter", "source_rows": 1},
    {"rxcui": "600", "name": "test drug f", "severity": "moderate", "source": "ddinter", "source_rows": 2},
    {"rxcui": "700", "name": "test drug g", "severity": "moderate", "source": "ddinter", "source_rows": 1},
    {"rxcui": "800", "name": "test drug h", "severity": "unknown", "source": "ddinter", "source_rows": 1},
]


# --- helpers -------------------------------------------------------------------------------------
@pytest.fixture
def client(db):  # depends on db so the test database is emptied after every test
    return TestClient(app)


def make_user(db, role):
    user = User(
        full_name=f"Test {role}",
        email=f"{role}@example.com",
        hashed_password=hash_password(PASSWORD),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    return user


def auth(client, db, role="administrator"):
    make_user(db, role)
    r = client.post("/auth/login", json={"email": f"{role}@example.com", "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(autouse=True)
def _no_real_neo4j(monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("A test tried to reach the real Neo4j. Fake the graph function instead.")

    monkeypatch.setattr(gq, "get_driver", refuse)


@pytest.fixture
def fake_graph(monkeypatch):
    def graph_status():
        return {"nodes": {"Drug": 3}, "relationships": {"INTERACTS_WITH": 6}}

    def get_drug(rxcui):
        return DRUGS.get(rxcui)

    def search_drugs(text, limit):
        if "test" in text.lower():
            return [{"rxcui": "100", "name": "test drug a", "matched_brands": ["Test brand"]}][:limit]
        return []

    def interaction_counts(rxcui):
        counts = {s: 0 for s in gq.SEVERITIES}
        for item in NEIGHBOURS_OF_100:
            counts[item["severity"]] += 1
        return counts

    def neighbours(rxcui, severities, limit):
        rows = [
            dict(item, severity_text=gq.severity_text(item["severity"]))
            for item in NEIGHBOURS_OF_100
            if item["severity"] in severities
        ]
        return rows[:limit]

    def brands_of(rxcui):
        return [{"display_name": "Test brand", "name": "test brand", "source": "local_mapping"}]

    def classes_of(rxcui):
        return [{"class_id": "TEST1", "name": "Test class", "class_type": "ATC1-4", "source": "rxclass:ATC"}]

    def direct_interaction(a, b):
        if {a, b} == {"100", "200"}:
            return {"severity": "major", "severity_text": gq.severity_text("major"), "source": "ddinter", "source_rows": 1}
        return None

    def shared_classes(a, b):
        if {a, b} == {"100", "300"}:
            return classes_of(a)
        return []

    def shortest_path(a, b, severities, max_hops):
        if {a, b} == {"100", "300"} and max_hops >= 2 and "major" in severities:
            relation = {"severity": "major", "severity_text": gq.severity_text("major"), "source": "ddinter"}
            return {
                "drugs": [
                    {"rxcui": "100", "name": "test drug a"},
                    {"rxcui": "200", "name": "test drug b"},
                    {"rxcui": "300", "name": "test drug c"},
                ],
                "relations": [relation, relation],
            }
        return None

    for name, fn in {
        "graph_status": graph_status,
        "get_drug": get_drug,
        "search_drugs": search_drugs,
        "interaction_counts": interaction_counts,
        "neighbours": neighbours,
        "brands_of": brands_of,
        "classes_of": classes_of,
        "direct_interaction": direct_interaction,
        "shared_classes": shared_classes,
        "shortest_path": shortest_path,
    }.items():
        monkeypatch.setattr(gq, name, fn)


# --- access control ------------------------------------------------------------------------------
def test_graph_requires_login(client):
    assert client.get("/graph/status").status_code == 401


@pytest.mark.parametrize("role", ["administrator", "pharmacist", "researcher"])
def test_every_role_can_read_status(client, db, fake_graph, role):
    r = client.get("/graph/status", headers=auth(client, db, role))
    assert r.status_code == 200, r.text


# --- endpoints -----------------------------------------------------------------------------------
def test_status_has_counts_and_cautious_note(client, db, fake_graph):
    body = client.get("/graph/status", headers=auth(client, db)).json()
    assert body["nodes"] == {"Drug": 3}
    assert body["relationships"] == {"INTERACTS_WITH": 6}
    assert "pharmacist verification" in body["note"].lower()
    assert "postgresql" in body["source_of_truth"].lower()


def test_search_needs_at_least_two_characters(client, db, fake_graph):
    r = client.get("/graph/drugs/search", params={"q": "a"}, headers=auth(client, db))
    assert r.status_code == 422


def test_search_returns_matches(client, db, fake_graph):
    r = client.get("/graph/drugs/search", params={"q": "test"}, headers=auth(client, db))
    assert r.status_code == 200
    assert r.json()["results"] == [{"rxcui": "100", "name": "test drug a", "matched_brands": ["Test brand"]}]


def test_neighbours_default_shows_major_only(client, db, fake_graph):
    body = client.get("/graph/drugs/100/neighbours", headers=auth(client, db)).json()
    assert body["severities_shown"] == ["major"]
    assert body["counts_by_severity"] == {"major": 2, "moderate": 3, "minor": 0, "unknown": 1}
    assert body["matching"] == 2 and body["shown"] == 2 and body["truncated"] is False
    assert {n["severity"] for n in body["neighbours"]} == {"major"}
    assert "pharmacist verification" in body["note"].lower()


def test_neighbours_can_widen_severities_and_reports_truncation(client, db, fake_graph):
    r = client.get(
        "/graph/drugs/100/neighbours",
        params={"severity": ["major", "moderate"], "limit": 3},
        headers=auth(client, db),
    )
    body = r.json()
    assert body["matching"] == 5
    assert body["shown"] == 3
    assert body["truncated"] is True


def test_neighbours_rejects_unknown_severity(client, db, fake_graph):
    r = client.get("/graph/drugs/100/neighbours", params={"severity": "deadly"}, headers=auth(client, db))
    assert r.status_code == 422


def test_unknown_drug_is_404(client, db, fake_graph):
    r = client.get("/graph/drugs/999/profile", headers=auth(client, db))
    assert r.status_code == 404


def test_rxcui_must_be_digits(client, db, fake_graph):
    r = client.get("/graph/drugs/abc/profile", headers=auth(client, db))
    assert r.status_code == 422


def test_profile_lists_brands_classes_and_counts(client, db, fake_graph):
    body = client.get("/graph/drugs/100/profile", headers=auth(client, db)).json()
    assert body["drug"] == {"rxcui": "100", "name": "test drug a"}
    assert body["brands"][0]["display_name"] == "Test brand"
    assert body["classes"][0]["class_id"] == "TEST1"
    assert body["counts_by_severity"]["major"] == 2


def test_relation_with_direct_interaction(client, db, fake_graph):
    body = client.get("/graph/relation", params={"a": "100", "b": "200"}, headers=auth(client, db)).json()
    assert body["direct_interaction"]["severity"] == "major"
    assert body["direct_interaction"]["source"] == "ddinter"
    assert "verification is recommended" in body["message"]


def test_relation_without_interaction_is_cautious(client, db, fake_graph):
    body = client.get("/graph/relation", params={"a": "100", "b": "300"}, headers=auth(client, db)).json()
    assert body["direct_interaction"] is None
    assert body["shared_classes"][0]["class_id"] == "TEST1"
    assert "does not mean that none exists" in body["message"]


def test_relation_needs_two_different_drugs(client, db, fake_graph):
    r = client.get("/graph/relation", params={"a": "100", "b": "100"}, headers=auth(client, db))
    assert r.status_code == 422


def test_path_found(client, db, fake_graph):
    r = client.get("/graph/path", params={"start": "100", "end": "300", "max_hops": 2}, headers=auth(client, db))
    body = r.json()
    assert body["found"] is True and body["hops"] == 2
    assert [d["rxcui"] for d in body["drugs"]] == ["100", "200", "300"]
    assert "exploration aid" in body["note"]


def test_path_not_found_is_cautious(client, db, fake_graph):
    r = client.get("/graph/path", params={"start": "100", "end": "300", "max_hops": 1}, headers=auth(client, db))
    body = r.json()
    assert body["found"] is False
    assert "says nothing about the safety" in body["message"]


def test_path_limits(client, db, fake_graph):
    headers = auth(client, db)
    same = client.get("/graph/path", params={"start": "100", "end": "100"}, headers=headers)
    too_long = client.get("/graph/path", params={"start": "100", "end": "300", "max_hops": 4}, headers=headers)
    assert same.status_code == 422
    assert too_long.status_code == 422


def test_graph_down_gives_503(client, db, monkeypatch):
    def down():
        raise GraphUnavailable("simulated")

    monkeypatch.setattr(gq, "graph_status", down)
    r = client.get("/graph/status", headers=auth(client, db))
    assert r.status_code == 503
    assert "not available" in r.json()["detail"]
    assert "simulated" not in r.json()["detail"]


# --- query layer (Neo4j replaced by a canned answer) ---------------------------------------------
def test_severity_text():
    assert gq.severity_text("unknown") == "severity not specified by the source"
    assert gq.severity_text("major") == "major, as labelled by the source"


def test_search_merges_name_and_brand_matches(monkeypatch):
    seen = []

    def fake_run(query, **params):
        seen.append(params)
        if "Brand" in query:
            return [{"rxcui": "6809", "name": "metformin", "brands": ["Glucophage"]}]
        return [{"rxcui": "6809", "name": "metformin"}, {"rxcui": "1", "name": "zzz test"}]

    monkeypatch.setattr(gq, "_run", fake_run)
    result = gq.search_drugs("  Gluco ", 10)
    assert result == [
        {"rxcui": "6809", "name": "metformin", "matched_brands": ["Glucophage"]},
        {"rxcui": "1", "name": "zzz test", "matched_brands": []},
    ]
    assert seen[0]["text"] == "gluco"  # trimmed and lowercased, passed as a parameter


def test_interaction_counts_group_missing_severity_as_unknown(monkeypatch):
    rows = [{"severity": "major", "n": 2}, {"severity": None, "n": 3}, {"severity": "odd", "n": 1}]
    monkeypatch.setattr(gq, "_run", lambda query, **params: rows)
    assert gq.interaction_counts("100") == {"major": 2, "moderate": 0, "minor": 0, "unknown": 4}


def test_shortest_path_adds_severity_text_and_uses_hop_limit(monkeypatch):
    seen = {}

    def fake_run(query, **params):
        seen["query"], seen["params"] = query, params
        return [
            {
                "drugs": [{"rxcui": "1", "name": "a"}, {"rxcui": "2", "name": "b"}],
                "relations": [{"severity": "unknown", "source": "ddinter"}],
            }
        ]

    monkeypatch.setattr(gq, "_run", fake_run)
    result = gq.shortest_path("1", "2", ["major", "unknown"], 2)
    assert "*..2" in seen["query"]
    assert seen["params"] == {"a": "1", "b": "2", "severities": ["major", "unknown"]}
    assert result["relations"][0]["severity_text"] == "severity not specified by the source"


def test_shortest_path_rejects_non_integer_hops(monkeypatch):
    monkeypatch.setattr(gq, "_run", lambda query, **params: pytest.fail("the query must not run"))
    with pytest.raises(ValueError):
        gq.shortest_path("1", "2", ["major"], "2) MATCH (n) DETACH DELETE n //")


def test_shortest_path_none_when_no_rows(monkeypatch):
    monkeypatch.setattr(gq, "_run", lambda query, **params: [])
    assert gq.shortest_path("1", "2", ["major"], 2) is None