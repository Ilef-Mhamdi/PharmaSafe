import pytest
from sqlalchemy import inspect

from app.services import rxnav
from app.services.safety import _resolve


def test_runs_on_the_throwaway_database(db):
    assert db.get_bind().url.database == "pharmasafe_test"


def test_tables_are_created(db):
    tables = set(inspect(db.get_bind()).get_table_names())
    assert {"users", "patients", "drugs", "drug_interactions", "medications", "allergies"} <= tables


def test_real_rxnav_is_blocked():
    with pytest.raises(AssertionError):
        rxnav._get("/rxcui.json")


def test_combination_keeps_both_ingredients(db):
    match_type, drugs = _resolve(db, "Acetaminophen 325 MG / Oxycodone Hydrochloride 10 MG Oral Tablet")
    assert match_type == "exact"
    assert sorted(d.name for d in drugs) == ["acetaminophen", "oxycodone"]


def test_unknown_part_makes_the_line_partial_not_silent(db):
    match_type, drugs = _resolve(db, "Acetaminophen 325 MG / Unknownium 5 MG")
    assert match_type == "partial"
    assert [d.name for d in drugs] == ["acetaminophen"]