"""Read-only label endpoint. The label text below is a test fixture, not real label content."""
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.drug import Drug, DrugSynonym
from app.models.drug_label import DrugLabel
from app.models.medication import Medication
from test_api import login, make_user


@pytest.fixture
def client(db):
    return TestClient(app)


def seed(db):
    with_label = Drug(rxcui="T-OXY", name="oxycodone", tty="IN")
    without_label = Drug(rxcui="T-ACET", name="acetaminophen", tty="IN")
    db.add_all([with_label, without_label])
    db.flush()
    for position, code in enumerate(["34066-1", "34070-3"], start=1):
        db.add(
            DrugLabel(
                drug_id=with_label.id, set_id="test-set", version=1, effective_time=date(2025, 1, 2),
                label_title="TEST LABEL", label_type="human prescription", match_method="rxcui",
                position=position, section_code=code, section_title=f"Section {position}",
                text=f"fixture text {position}", source="import:dailymed",
            )
        )
    combo = Medication(name="Test combination", normalized_name="acetaminophen / oxycodone")
    db.add(combo)
    db.commit()
    return with_label, combo


def get(client, medication_id, headers=None):
    return client.get(f"/drug-labels/medication/{medication_id}", headers=headers)


def test_labels_need_a_login(client, db):
    _, combo = seed(db)
    assert get(client, combo.id).status_code in (401, 403)


@pytest.mark.parametrize("role", ["administrator", "pharmacist", "researcher"])
def test_every_role_reads_labels(client, db, role):
    _, combo = seed(db)
    headers = login(client, make_user(db, role).email)
    assert get(client, combo.id, headers).status_code == 200


def test_combination_shows_which_ingredient_has_no_label(client, db):
    _, combo = seed(db)
    headers = login(client, make_user(db, "pharmacist").email)
    body = get(client, combo.id, headers).json()
    by_name = {i["name"]: i for i in body["ingredients"]}

    assert body["is_combination"] is True
    assert "Verification by a pharmacist is recommended" in body["disclaimer"]
    assert by_name["acetaminophen"]["label"] is None
    label = by_name["oxycodone"]["label"]
    assert [s["code"] for s in label["sections"]] == ["34066-1", "34070-3"]
    assert label["url"].endswith("setid=test-set")
    assert label["effective_date"] == "2025-01-02"


def test_approximate_synonym_is_flagged(client, db):
    drug, _ = seed(db)
    db.add(DrugSynonym(term="oxycodon", drug_id=drug.id, match_type="approximate"))
    medication = Medication(name="oxycodon 5 mg")
    db.add(medication)
    db.commit()
    headers = login(client, make_user(db, "pharmacist").email)
    [ingredient] = get(client, medication.id, headers).json()["ingredients"]
    assert ingredient["name"] == "oxycodone"
    assert ingredient["approximate_name_match"] is True


def test_unknown_medication_is_404(client, db):
    headers = login(client, make_user(db, "pharmacist").email)
    assert get(client, 999999, headers).status_code == 404
