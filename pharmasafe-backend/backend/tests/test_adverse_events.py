"""openFDA reaction endpoints and import script. Counts and terms below are test fixtures, not real data."""
from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models.adverse_event import AdverseEvent
from app.models.audit_log import AuditLog
from app.models.drug import Drug
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent, MedicationEventType
from app.models.patient import Patient
from scripts.import_openfda import save_events
from test_api import login, make_user


@pytest.fixture
def client(db):
    return TestClient(app)


def answer(*results):
    return {
        "query": {"search": "test-search", "count": "test-count", "limit": 20},
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "last_updated": "2026-01-01",
        "results": [{"term": term, "count": count} for term, count in results],
    }


def seed(db):
    drug = Drug(rxcui="T-OXY", name="oxycodone", tty="IN")
    other = Drug(rxcui="T-ACET", name="acetaminophen", tty="IN")
    medication = Medication(name="Test combination", normalized_name="acetaminophen / oxycodone")
    patient = Patient(first_name="Test", last_name="Patient")
    db.add_all([drug, other, medication, patient])
    db.flush()
    db.add(
        MedicationEvent(
            patient_id=patient.id, medication_id=medication.id,
            event_type=MedicationEventType.started, event_date=date(2025, 1, 1),
        )
    )
    save_events(db, drug.id, answer(("LESS REPORTED", 2), ("MOST REPORTED", 9)))
    db.commit()
    return drug, medication, patient


def paths(drug, medication, patient):
    return (
        f"/adverse-events/drug/{drug.id}",
        f"/adverse-events/medication/{medication.id}",
        f"/patients/{patient.id}/adverse-events",
    )


def test_login_is_required(client, db):
    for path in paths(*seed(db)):
        assert client.get(path).status_code in (401, 403)


def test_researcher_reads_reference_data_but_not_patients(client, db):
    drug_path, medication_path, patient_path = paths(*seed(db))
    headers = login(client, make_user(db, "researcher").email)
    assert client.get(drug_path, headers=headers).status_code == 200
    assert client.get(medication_path, headers=headers).status_code == 200
    assert client.get(patient_path, headers=headers).status_code == 403


@pytest.mark.parametrize("role", ["administrator", "pharmacist"])
def test_patient_view_is_cautious_ordered_and_audited(client, db, role):
    _, _, patient = seed(db)
    headers = login(client, make_user(db, role).email)
    path = f"/patients/{patient.id}/adverse-events"
    body = client.get(path, headers=headers).json()

    assert body["statement"].startswith("Reported association, not confirmed causality.")
    assert any("denominator" in limit for limit in body["limits"])
    assert body["evidence_type"] == "retrieved_evidence"
    by_name = {i["name"]: i for i in body["medications"][0]["ingredients"]}
    assert [r["term"] for r in by_name["oxycodone"]["reactions"]] == ["MOST REPORTED", "LESS REPORTED"]
    assert by_name["oxycodone"]["source"] == "import:openfda"
    assert by_name["acetaminophen"]["reactions"] == []
    assert db.query(AuditLog).filter(AuditLog.path == path).count() == 1


def test_unknown_ids_give_404(client, db):
    headers = login(client, make_user(db, "pharmacist").email)
    for path in ("/adverse-events/drug/999", "/adverse-events/medication/999", "/patients/999/adverse-events"):
        assert client.get(path, headers=headers).status_code == 404


def test_reimport_replaces_only_that_drugs_openfda_rows(db):
    drug, _, _ = seed(db)
    db.add(AdverseEvent(drug_id=drug.id, reaction_term="KEPT", source="manual_entry"))
    save_events(db, drug.id, answer(("NEW", 1)))
    db.commit()
    assert sorted(r.reaction_term for r in db.query(AdverseEvent).all()) == ["KEPT", "NEW"]
