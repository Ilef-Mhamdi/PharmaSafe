"""
Similar-case search (cahier 6.8). Drugs, classes and patients below are test fixtures (T- codes), not real data.

Fixture profiles (ingredients ever had):
    P1 (query): A, B, C          C is in class X
    P2:         A, B
    P3:         A, D             D is in class X
    P4:         D
Expected cosine similarities to P1 (0/1 vectors: shared / sqrt(|P1| * |other|)):
    variant ingredients:          P2 = 2/sqrt(3*2) = 0.8165, P3 = 1/sqrt(3*2) = 0.4082, P4 = 0
    variant ingredients_classes:  P1 = {A,B,C,X}
                                  P2 = {A,B}   -> 2/sqrt(4*2) = 0.7071
                                  P3 = {A,D,X} -> 2/sqrt(4*3) = 0.5774
                                  P4 = {D,X}   -> 1/sqrt(4*2) = 0.3536
"""
from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.audit_log import AuditLog
from app.models.drug import Drug
from app.models.drug_class import DrugClass, DrugClassMember
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent, MedicationEventType
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem
from app.services.similar_cases import VARIANT_CLASSES, VARIANT_INGREDIENTS, build_case_base, search_similar
from test_api import login, make_user


@pytest.fixture
def client(db):
    return TestClient(app)


def seed(db, build=True):
    drugs = {k: Drug(rxcui=f"T-{k}", name=f"drug {k.lower()}", tty="IN") for k in "ABCD"}
    meds = {k: Medication(name=f"Med {k}", rxnorm_code=f"T-{k}") for k in "ABCD"}
    klass = DrugClass(source="test", source_class_id="X", name="class x", class_type="EPC")
    db.add_all([*drugs.values(), *meds.values(), klass])
    db.flush()
    db.add_all([
        DrugClassMember(drug_id=drugs["C"].id, drug_class_id=klass.id, source="test"),
        DrugClassMember(drug_id=drugs["D"].id, drug_class_id=klass.id, source="test"),
    ])
    patients = {}
    for name, letters in {"P1": "ABC", "P2": "AB", "P3": "AD", "P4": "D"}.items():
        p = Patient(first_name=name, last_name="Test", sex="F", date_of_birth=date(1990, 1, 1))
        db.add(p)
        db.flush()
        patients[name] = p
        for letter in letters:
            if name == "P1" and letter == "C":
                # one ingredient through a prescription item, to cover the second path of the profile
                rx = Prescription(patient_id=p.id)
                db.add(rx)
                db.flush()
                db.add(PrescriptionItem(prescription_id=rx.id, medication_id=meds[letter].id))
            else:
                db.add(MedicationEvent(patient_id=p.id, medication_id=meds[letter].id,
                                       event_type=MedicationEventType.started, event_date=date(2025, 1, 1)))
    db.commit()
    if build:
        build_case_base(db, apply=True)
    return patients, meds


def scores(result):
    return {m["case_patient_id"]: m["similarity"] for m in result["matches"]}


def test_ingredient_variant_ranks_by_cosine_and_excludes_the_patient(db):
    patients, _ = seed(db)
    p = {k: v.id for k, v in patients.items()}
    result = search_similar(db, p["P1"], VARIANT_INGREDIENTS, k=10)
    assert result["status"] == "ok"
    assert p["P1"] not in scores(result)
    assert [m["case_patient_id"] for m in result["matches"]] == [p["P2"], p["P3"], p["P4"]]
    assert scores(result) == {p["P2"]: pytest.approx(0.8165, abs=1e-4),
                              p["P3"]: pytest.approx(0.4082, abs=1e-4),
                              p["P4"]: pytest.approx(0.0, abs=1e-4)}


def test_matches_are_explained(db):
    patients, _ = seed(db)
    result = search_similar(db, patients["P1"].id, VARIANT_INGREDIENTS, k=10)
    p3 = next(m for m in result["matches"] if m["case_patient_id"] == patients["P3"].id)
    assert p3["shared_ingredients"] == ["drug a"]
    assert p3["only_in_case"] == ["drug d"]
    assert p3["only_in_patient"] == ["drug b", "drug c"]
    assert p3["shared_classes"] == []
    assert p3["age_years"] is not None and p3["sex"] == "F"
    assert result["query_ingredients"] == ["drug a", "drug b", "drug c"]


def test_class_variant_sees_shared_classes(db):
    patients, _ = seed(db)
    p = {k: v.id for k, v in patients.items()}
    result = search_similar(db, p["P1"], VARIANT_CLASSES, k=10)
    assert scores(result) == {p["P2"]: pytest.approx(0.7071, abs=1e-4),
                              p["P3"]: pytest.approx(0.5774, abs=1e-4),
                              p["P4"]: pytest.approx(0.3536, abs=1e-4)}
    p4 = next(m for m in result["matches"] if m["case_patient_id"] == p["P4"])
    assert p4["shared_ingredients"] == [] and p4["shared_classes"] == ["class x"]


def test_k_limits_the_number_of_matches(db):
    patients, _ = seed(db)
    assert len(search_similar(db, patients["P1"].id, k=1)["matches"]) == 1


def test_no_case_base_and_empty_profile(db):
    patients, _ = seed(db, build=False)
    assert search_similar(db, patients["P1"].id)["status"] == "no_case_base"
    build_case_base(db, apply=True)
    lonely = Patient(first_name="No", last_name="Meds")
    db.add(lonely)
    db.commit()
    result = search_similar(db, lonely.id)
    assert result["status"] == "empty_profile" and result["matches"] == []


def test_query_uses_current_data_and_reports_unknown_ingredients(db):
    patients, _ = seed(db)
    new_drug = Drug(rxcui="T-E", name="drug e", tty="IN")
    new_med = Medication(name="Med E", rxnorm_code="T-E")
    unlinked = Medication(name="Unlinked med")  # no rxnorm code: counted, never guessed
    db.add_all([new_drug, new_med, unlinked])
    db.flush()
    for med in (new_med, unlinked):
        db.add(MedicationEvent(patient_id=patients["P2"].id, medication_id=med.id,
                               event_type=MedicationEventType.started, event_date=date(2026, 1, 1)))
    db.commit()
    result = search_similar(db, patients["P2"].id)
    assert result["not_in_vocabulary"] == ["drug e"]
    assert result["ingredients_without_rxnorm_link"] == 1
    assert result["query_ingredients"] == ["drug a", "drug b"]


def test_unknown_variant_is_refused(db):
    with pytest.raises(ValueError):
        search_similar(db, 1, variant="neural")


# --- API ------------------------------------------------------------------------------------------

def test_api_requires_login_and_blocks_researchers(client, db):
    patients, _ = seed(db)
    path = f"/patients/{patients['P1'].id}/similar-cases"
    assert client.get(path).status_code in (401, 403)
    researcher = login(client, make_user(db, "researcher").email)
    assert client.get(path, headers=researcher).status_code == 403


def test_api_answer_carries_its_limits_and_is_audited(client, db):
    patients, _ = seed(db)
    headers = login(client, make_user(db, "pharmacist").email)
    path = f"/patients/{patients['P1'].id}/similar-cases"
    r = client.get(path, params={"variant": "ingredients_classes", "k": 2}, headers=headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["evidence_type"] == "vector_similarity"
    assert "not a diagnosis" in body["statement"] and body["limits"]
    assert body["variant"] == "ingredients_classes" and len(body["matches"]) == 2
    assert db.query(AuditLog).filter(AuditLog.path == path).count() >= 1


def test_api_validation(client, db):
    patients, _ = seed(db)
    headers = login(client, make_user(db, "pharmacist").email)
    assert client.get("/patients/999999/similar-cases", headers=headers).status_code == 404
    path = f"/patients/{patients['P1'].id}/similar-cases"
    assert client.get(path, params={"variant": "neural"}, headers=headers).status_code == 422
    assert client.get(path, params={"k": 0}, headers=headers).status_code == 422
    assert client.get(path, params={"k": 21}, headers=headers).status_code == 422
