"""
Which potential issues become dashboard alerts.
Interaction rows here are test fixtures, not clinical data.
"""
from datetime import date

from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.main import app
from app.models.analysis import Alert, AnalysisResult
from app.models.drug_interaction import DrugInteraction
from app.models.medication import Medication
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem, PrescriptionStatus
from app.models.user import User
from app.schemas.reconciliation import ReconcileLine, ReconcileRequest
from app.services.alerts import reconciliation_issues
from app.services.reconciliation import reconcile

PASSWORD = "Test-password-123"


def add_interaction(db, number, other_drug, severity):
    db.add(
        DrugInteraction(
            source="test", source_id_a=f"A{number}", source_id_b=f"B{number}",
            drug_a_name=other_drug, drug_b_name="warfarin", severity=severity,
        )
    )


def test_only_major_and_moderate_interactions_create_alerts(db):
    pairs = [("aspirin", "major"), ("ibuprofen", "moderate"), ("metformin", "minor"), ("amoxicillin", "unknown")]
    for number, (drug, severity) in enumerate(pairs):
        add_interaction(db, number, drug, severity)

    patient = Patient(first_name="Test", last_name="Patient")
    db.add(patient)
    db.flush()
    prescription = Prescription(patient_id=patient.id, issued_date=date(2026, 1, 1), status=PrescriptionStatus.confirmed)
    db.add(prescription)
    db.flush()
    for name in ["warfarin"] + [drug for drug, _ in pairs]:
        med = Medication(name=name)
        db.add(med)
        db.flush()
        db.add(PrescriptionItem(prescription_id=prescription.id, medication_id=med.id, dose="1 tablet"))
    db.add(
        User(
            full_name="Test pharmacist", email="pharmacist@example.com",
            hashed_password=hash_password(PASSWORD), role="pharmacist", is_active=True,
        )
    )
    patient_id = patient.id
    db.commit()

    client = TestClient(app)
    token = client.post("/auth/login", json={"email": "pharmacist@example.com", "password": PASSWORD}).json()
    headers = {"Authorization": f"Bearer {token['access_token']}"}
    r = client.post("/safety/check", json={"patient_id": patient_id}, headers=headers)
    assert r.status_code == 200, r.text

    # The safety check still returns every pair.
    every_severity = {"major", "moderate", "minor", "unknown"}
    assert {i["severity"] for i in r.json()["interactions"]} == every_severity

    # The saved analysis keeps every pair too.
    analysis = db.query(AnalysisResult).one()
    assert {i["severity"] for i in analysis.result["interactions"]} == every_severity

    # Only major and moderate become alerts.
    assert sorted(a.severity for a in db.query(Alert).all()) == ["major", "moderate"]
    assert analysis.alert_count == 2


def test_duplicates_and_omissions_still_create_issues(db):
    add_interaction(db, 0, "aspirin", "unknown")
    db.commit()
    request = ReconcileRequest(
        list_a=[ReconcileLine(text="Metformin 500 mg")],
        list_b=[ReconcileLine(text=t) for t in ["Warfarin 5 mg", "Aspirin 81 mg", "Aspirin 325 mg"]],
    )
    issues = reconciliation_issues(reconcile(db, request))
    assert sorted(i["alert_type"] for i in issues) == ["duplicate", "omission"]