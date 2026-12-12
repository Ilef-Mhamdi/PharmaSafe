from app.models.drug_interaction import DrugInteraction
from app.schemas.reconciliation import ReconcileLine, ReconcileRequest
from app.services.reconciliation import reconcile


def run(db, a, b):
    req = ReconcileRequest(
        list_a=[ReconcileLine(text=t) for t in a],
        list_b=[ReconcileLine(text=t) for t in b],
    )
    return reconcile(db, req)


# --- the four statuses ---------------------------------------------------------------------------
def test_omitted(db):
    r = run(db, ["Warfarin 5 mg once daily"], [])
    assert [i.status for i in r.items] == ["omitted"]
    assert r.items[0].drug.name == "warfarin"
    assert r.summary["omitted"] == 1


def test_added(db):
    r = run(db, [], ["Aspirin 81 mg daily"])
    assert [i.status for i in r.items] == ["added"]
    assert r.items[0].drug.name == "aspirin"


def test_continued_same_dose_ignoring_case_and_spacing(db):
    r = run(db, ["Warfarin 5 mg once daily"], ["warfarin 5   MG once daily"])
    assert [i.status for i in r.items] == ["continued"]
    assert r.items[0].note is None


def test_dose_changed(db):
    r = run(db, ["Warfarin 5 mg once daily"], ["Warfarin 7.5 mg once daily"])
    assert [i.status for i in r.items] == ["dose_changed"]
    assert "5 mg" in r.items[0].note and "7.5 mg" in r.items[0].note


def test_dose_missing_in_one_list_is_not_compared(db):
    r = run(db, ["Warfarin"], ["Warfarin 5 mg"])
    assert [i.status for i in r.items] == ["continued"]
    assert "not compared" in r.items[0].note


def test_mixed_lists_are_sorted_and_counted(db):
    r = run(
        db,
        ["Warfarin 5 mg once daily", "Aspirin 81 mg daily"],
        ["Warfarin 7.5 mg once daily", "Ibuprofen 400 mg"],
    )
    assert [i.status for i in r.items] == ["omitted", "dose_changed", "added"]
    assert [i.drug.name for i in r.items] == ["aspirin", "warfarin", "ibuprofen"]
    assert (r.summary["omitted"], r.summary["dose_changed"], r.summary["added"]) == (1, 1, 1)


# --- names that cannot be matched exactly --------------------------------------------------------
def test_unknown_name_is_listed_as_unresolved_not_compared(db):
    r = run(db, [], ["Unknownium 5 mg"])
    assert r.items == []
    assert len(r.unresolved) == 1
    assert r.unresolved[0].list == "B" and r.unresolved[0].reason == "none"


def test_approximate_match_needs_review(db):
    r = run(db, [], ["Amoxicilin 500 mg"])
    assert r.items[0].drug.name == "amoxicillin"
    assert r.items[0].needs_review is True


# --- duplicate therapy ---------------------------------------------------------------------------
def test_duplicate_therapy_in_one_list(db):
    r = run(db, [], ["Aspirin 81 mg daily", "Aspirin 325 mg once"])
    assert len(r.duplicates) == 1
    dup = r.duplicates[0]
    assert dup.list == "B" and dup.drug.name == "aspirin"
    assert dup.lines == ["Aspirin 81 mg daily", "Aspirin 325 mg once"]
    assert "Pharmacist review recommended" in dup.note
    assert r.summary["duplicates"] == 1


def test_different_drugs_are_not_duplicates(db):
    r = run(db, [], ["Warfarin 5 mg", "Aspirin 81 mg"])
    assert r.duplicates == []


# --- names starting with a quantity --------------------------------------------------------------
def test_leading_quantity_name_is_resolved(db):
    text = "1 ML medroxyprogesterone acetate 150 MG/ML Injection"
    r = run(db, [text], [text])
    assert len(r.items) == 1
    assert r.items[0].drug.name == "medroxyprogesterone"
    assert r.items[0].status == "continued"


# --- combination drugs (the fixed limit) ---------------------------------------------------------
def test_combination_gives_both_ingredients(db):
    r = run(db, ["Oxycodone 5 mg"], ["Acetaminophen 325 MG / Oxycodone 5 MG"])
    names = {i.drug.name: i for i in r.items}
    assert set(names) == {"acetaminophen", "oxycodone"}
    assert names["acetaminophen"].status == "added"


def test_combination_with_unknown_part_is_flagged_for_review(db):
    r = run(db, [], ["Acetaminophen 325 MG / Unknownium 5 MG"])
    assert [i.drug.name for i in r.items] == ["acetaminophen"]
    assert r.items[0].needs_review is True


def test_interaction_with_second_ingredient_of_a_combination_is_found(db):
    # Fixture pair (not a clinical claim): before the fix, "oxycodone" was never looked up.
    db.add(
        DrugInteraction(
            source="test", source_id_a="T1", source_id_b="T2",
            drug_a_name="oxycodone", drug_b_name="warfarin", severity="major",
        )
    )
    db.commit()
    r = run(db, [], ["Acetaminophen 325 MG / Oxycodone 5 MG", "Warfarin 5 mg once daily"])
    assert len(r.interactions_in_b) == 1
    alert = r.interactions_in_b[0]
    assert alert.severity == "major"
    assert {alert.drug_a.name, alert.drug_b.name} == {"oxycodone", "warfarin"}


def test_combination_creates_duplicate_with_single_ingredient_line(db):
    r = run(db, [], ["Acetaminophen 325 MG / Oxycodone 5 MG", "Oxycodone 5 mg"])
    assert [d.drug.name for d in r.duplicates] == ["oxycodone"]