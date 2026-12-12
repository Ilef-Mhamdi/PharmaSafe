"""
API tests on the throwaway database (pharmasafe_test, see conftest.py).

Real: FastAPI app, login, JWT tokens, role checks, audit middleware, safety check, database.
Fake: RxNav (dictionary in conftest.py). The LLM is never called.
Interaction rows and drug codes (T-...) used here are test fixtures, not clinical data.
"""
import re
from datetime import date

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.core.security import hash_password
from app.main import app
from app.models.allergy import Allergy, AllergySeverity
from app.models.audit_log import AuditLog
from app.models.drug import Drug
from app.models.drug_interaction import DrugInteraction
from app.models.medication import Medication
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem, PrescriptionStatus
from app.models.user import User

PASSWORD = "Test-password-123"

# Routers that main.py protects with patient_data (administrator + pharmacist only).
PATIENT_PREFIXES = [
    "/patients", "/prescriptions", "/allergies", "/medication-events",
    "/safety", "/reconciliation", "/extraction", "/alerts",
]


# --- helpers -------------------------------------------------------------------------------------
@pytest.fixture
def client(db):  # depends on db so the test database is emptied after every test
    return TestClient(app)


def make_user(db, role, email=None, active=True):
    user = User(
        full_name=f"Test {role}",
        email=email or f"{role}@example.com",
        hashed_password=hash_password(PASSWORD),
        role=role,
        is_active=active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(client, email):
    r = client.post("/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def admin_h(client, db):
    return login(client, make_user(db, "administrator").email)


@pytest.fixture
def pharmacist_h(client, db):
    return login(client, make_user(db, "pharmacist").email)


@pytest.fixture
def researcher_h(client, db):
    return login(client, make_user(db, "researcher").email)


def register(client, email, headers=None, **extra):
    body = {"full_name": "Someone", "email": email, "password": PASSWORD, **extra}
    return client.post("/auth/register", json=body, headers=headers)


def gated_routes(prefix):
    """(METHOD, path) of every route under a prefix, read from the real app."""
    found = []
    for route in app.routes:
        if isinstance(route, APIRoute) and (route.path == prefix or route.path.startswith(prefix + "/")):
            path = re.sub(r"\{[^}]+\}", "1", route.path)
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                found.append((method, path))
    segments = sorted({"/" + r.path.split("/")[1] for r in app.routes if isinstance(r, APIRoute)})
    assert found, f"No route under {prefix}. The real first path segments are: {segments}"
    return found


def call(client, method, path, headers=None):
    kwargs = {"headers": headers}
    if method in ("POST", "PUT", "PATCH"):
        kwargs["json"] = {}
    return client.request(method, path, **kwargs)


# --- login ---------------------------------------------------------------------------------------
def test_login_success(client, db):
    user = make_user(db, "pharmacist")
    r = client.post("/auth/login", json={"email": user.email, "password": PASSWORD})
    assert r.status_code == 200
    body = r.json()
    assert body["token_type"] == "bearer" and body["access_token"]
    assert body["user"]["role"] == "pharmacist"
    assert "hashed_password" not in body["user"]


def test_wrong_password_and_unknown_email_give_the_same_401(client, db):
    user = make_user(db, "pharmacist")
    wrong = client.post("/auth/login", json={"email": user.email, "password": "not-the-password"})
    unknown = client.post("/auth/login", json={"email": "nobody@example.com", "password": PASSWORD})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_inactive_user_cannot_log_in(client, db):
    user = make_user(db, "pharmacist", active=False)
    r = client.post("/auth/login", json={"email": user.email, "password": PASSWORD})
    assert r.status_code == 401


def test_me_needs_a_valid_token(client, pharmacist_h):
    assert client.get("/auth/me", headers=pharmacist_h).status_code == 200
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_deactivated_user_token_stops_working(client, db):
    user = make_user(db, "pharmacist")
    headers = login(client, user.email)
    assert client.get("/auth/me", headers=headers).status_code == 200
    user.is_active = False
    db.commit()
    assert client.get("/auth/me", headers=headers).status_code == 401


# --- registration --------------------------------------------------------------------------------
def test_first_account_becomes_administrator(client, db):
    r = register(client, "first@example.com", role="pharmacist")  # the requested role is ignored
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "administrator"


def test_registration_is_closed_after_the_first_account(client, db):
    register(client, "first@example.com")
    r = register(client, "second@example.com")
    assert r.status_code == 401
    assert db.query(User).count() == 1


def test_non_admin_cannot_register_accounts(client, pharmacist_h, researcher_h):
    assert register(client, "x1@example.com", headers=pharmacist_h).status_code == 403
    assert register(client, "x2@example.com", headers=researcher_h).status_code == 403


def test_admin_creates_a_pharmacist_and_cannot_choose_the_role_here(client, admin_h):
    r = register(client, "new@example.com", headers=admin_h, role="administrator")
    assert r.status_code == 201
    assert r.json()["user"]["role"] == "pharmacist"


def test_duplicate_email_is_refused(client, admin_h):
    assert register(client, "dup@example.com", headers=admin_h).status_code == 201
    assert register(client, "dup@example.com", headers=admin_h).status_code == 409


# --- role rules ----------------------------------------------------------------------------------
@pytest.mark.parametrize("prefix", PATIENT_PREFIXES)
def test_researcher_gets_403_on_every_patient_level_route(client, researcher_h, prefix):
    for method, path in gated_routes(prefix):
        r = call(client, method, path, researcher_h)
        assert r.status_code == 403, f"{method} {path} -> {r.status_code}"


@pytest.mark.parametrize("prefix", PATIENT_PREFIXES)
def test_no_token_gives_401_on_patient_level_routes(client, prefix):
    for method, path in gated_routes(prefix):
        r = call(client, method, path)
        assert r.status_code == 401, f"{method} {path} -> {r.status_code}"


def test_researcher_cannot_write_to_catalog_routes_but_can_read(client, researcher_h):
    writes, reads = [], []
    for prefix in ("/medications", "/drugs", "/brands"):
        for method, path in gated_routes(prefix):
            (reads if method == "GET" else writes).append((method, path))
    assert writes, "no write route found under /medications, /drugs, /brands"
    for method, path in writes:
        r = call(client, method, path, researcher_h)
        assert r.status_code == 403, f"{method} {path} -> {r.status_code}"
    for method, path in reads:
        r = call(client, method, path, researcher_h)
        assert r.status_code not in (401, 403), f"{method} {path} -> {r.status_code}"


@pytest.mark.parametrize("prefix", ["/users", "/audit"])
def test_users_and_audit_are_admin_only(client, pharmacist_h, researcher_h, prefix):
    for headers in (pharmacist_h, researcher_h):
        for method, path in gated_routes(prefix):
            r = call(client, method, path, headers)
            assert r.status_code == 403, f"{method} {path} -> {r.status_code}"


def test_admin_can_use_users_and_audit(client, admin_h):
    assert client.get("/users/", headers=admin_h).status_code == 200
    for method, path in gated_routes("/audit"):
        if method == "GET":
            r = client.get(path, headers=admin_h)
            assert r.status_code not in (401, 403), f"GET {path} -> {r.status_code}"


def test_research_is_for_researchers_and_administrators_only(client, pharmacist_h, researcher_h, admin_h):
    gets = [path for method, path in gated_routes("/research") if method == "GET"]
    assert gets, "no GET route under /research"
    for path in gets:
        assert client.get(path, headers=pharmacist_h).status_code == 403, path
        for headers in (researcher_h, admin_h):
            assert client.get(path, headers=headers).status_code not in (401, 403), path


def test_admin_cannot_demote_own_account(client, db):
    admin = make_user(db, "administrator")
    admin_id = admin.id
    headers = login(client, admin.email)
    r = client.patch(f"/users/{admin_id}", json={"role": "pharmacist"}, headers=headers)
    assert r.status_code == 400


def test_admin_creates_a_researcher_account(client, admin_h):
    body = {"full_name": "R", "email": "r@example.com", "password": PASSWORD, "role": "researcher"}
    r = client.post("/users/", json=body, headers=admin_h)
    assert r.status_code == 201
    assert r.json()["role"] == "researcher"


def test_pharmacist_can_read_and_write_patients(client, pharmacist_h):
    r = client.post("/patients/", json={"first_name": "Test", "last_name": "Patient"}, headers=pharmacist_h)
    assert r.status_code == 201
    patient_id = r.json()["id"]
    assert client.get("/patients/", headers=pharmacist_h).status_code == 200
    assert client.get(f"/patients/{patient_id}", headers=pharmacist_h).status_code == 200


# --- audit log -----------------------------------------------------------------------------------
def test_writes_are_audited(client, db, pharmacist_h):
    r = client.post("/patients/", json={"first_name": "A", "last_name": "B"}, headers=pharmacist_h)
    assert r.status_code == 201
    row = db.query(AuditLog).filter(AuditLog.action == "POST /patients/").one()
    assert row.user_role == "pharmacist"
    assert row.status_code == 201


def test_failed_login_is_audited(client, db):
    make_user(db, "pharmacist")
    client.post("/auth/login", json={"email": "pharmacist@example.com", "password": "wrong-password"})
    assert db.query(AuditLog).filter(AuditLog.action == "login_failed").count() == 1


# --- safety check: allergy and interaction paths --------------------------------------------------
def make_patient(db, meds, allergies=()):
    """meds: names or (name, rxnorm_code). allergies: substances. Returns (patient_id, [medication ids])."""
    patient = Patient(first_name="Test", last_name="Patient")
    db.add(patient)
    db.flush()
    prescription = Prescription(patient_id=patient.id, issued_date=date(2026, 1, 1), status=PrescriptionStatus.confirmed)
    db.add(prescription)
    db.flush()
    med_ids = []
    for entry in meds:
        name, code = entry if isinstance(entry, tuple) else (entry, None)
        med = Medication(name=name, rxnorm_code=code)
        db.add(med)
        db.flush()
        db.add(PrescriptionItem(prescription_id=prescription.id, medication_id=med.id, dose="1 tablet"))
        med_ids.append(med.id)
    for substance in allergies:
        db.add(Allergy(patient_id=patient.id, substance=substance, severity=AllergySeverity.severe))
    patient_id = patient.id
    db.commit()
    return patient_id, med_ids


def safety_check(client, headers, patient_id):
    r = client.post("/safety/check", json={"patient_id": patient_id}, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_penicillin_allergy_with_same_ingredient_gives_an_allergy_alert(client, db, pharmacist_h):
    pid, med_ids = make_patient(db, ["Penicillin V 500 MG Oral Tablet"], allergies=["Penicillin V"])
    result = safety_check(client, pharmacist_h, pid)
    assert len(result["allergy_alerts"]) == 1
    alert = result["allergy_alerts"][0]
    assert alert["drug"]["name"] == "penicillin v"
    assert alert["allergy_severity"] == "severe"
    assert alert["medication_ids"] == med_ids
    assert alert["needs_review"] is False


def test_amoxicillin_allergy_with_amoxicillin_prescribed_gives_an_alert(client, db, pharmacist_h):
    pid, _ = make_patient(db, ["Amoxicillin 500 MG Oral Tablet"], allergies=["Amoxicillin"])
    result = safety_check(client, pharmacist_h, pid)
    assert [a["drug"]["name"] for a in result["allergy_alerts"]] == ["amoxicillin"]


def test_allergy_to_second_ingredient_of_a_combination_gives_an_alert(client, db, pharmacist_h):
    pid, med_ids = make_patient(db, ["Acetaminophen 325 MG / Oxycodone 5 MG"], allergies=["Oxycodone"])
    result = safety_check(client, pharmacist_h, pid)
    assert [a["drug"]["name"] for a in result["allergy_alerts"]] == ["oxycodone"]
    assert result["allergy_alerts"][0]["medication_ids"] == med_ids


def test_stored_single_code_does_not_hide_the_second_ingredient(client, db, pharmacist_h):
    # A combination whose stored rxnorm_code is only the first ingredient (the old blind spot).
    db.add(Drug(rxcui="T-ACET", name="acetaminophen", tty="IN"))
    db.commit()
    pid, _ = make_patient(db, [("Acetaminophen 325 MG / Oxycodone 5 MG", "T-ACET")], allergies=["Oxycodone"])
    result = safety_check(client, pharmacist_h, pid)
    assert [a["drug"]["name"] for a in result["allergy_alerts"]] == ["oxycodone"]
    names = {d["name"] for d in result["medications"][0]["drugs"]}
    assert names == {"acetaminophen", "oxycodone"}


def test_different_ingredient_gives_no_allergy_alert(client, db, pharmacist_h):
    pid, _ = make_patient(db, ["Warfarin 5 MG Oral Tablet"], allergies=["Aspirin"])
    assert safety_check(client, pharmacist_h, pid)["allergy_alerts"] == []


def test_class_cross_reaction_is_a_known_limit_not_detected(client, db, pharmacist_h):
    # Known limit 2: penicillin V allergy + amoxicillin prescribed is NOT flagged (same-ingredient only).
    pid, _ = make_patient(db, ["Amoxicillin 500 MG Oral Tablet"], allergies=["Penicillin V"])
    result = safety_check(client, pharmacist_h, pid)
    assert result["allergy_alerts"] == []
    assert any("cross-reactions" in text for text in result["limitations"])


def test_non_drug_allergen_is_listed_as_not_checked(client, db, pharmacist_h):
    pid, _ = make_patient(db, ["Warfarin 5 MG Oral Tablet"], allergies=["latex"])
    result = safety_check(client, pharmacist_h, pid)
    assert result["allergy_alerts"] == []
    assert [u["reason"] for u in result["unresolved_allergies"]] == ["not_a_drug"]


def test_interaction_with_second_ingredient_of_a_combination_through_the_api(client, db, pharmacist_h):
    db.add(
        DrugInteraction(
            source="test", source_id_a="T1", source_id_b="T2",
            drug_a_name="oxycodone", drug_b_name="warfarin", severity="major",
        )
    )
    db.commit()
    pid, med_ids = make_patient(db, ["Acetaminophen 325 MG / Oxycodone 5 MG", "Warfarin 5 MG Oral Tablet"])
    result = safety_check(client, pharmacist_h, pid)
    assert len(result["interactions"]) == 1
    interaction = result["interactions"][0]
    assert interaction["severity"] == "major"
    assert {interaction["drug_a"]["name"], interaction["drug_b"]["name"]} == {"oxycodone", "warfarin"}
    assert interaction["medication_ids"] == sorted(med_ids)


def test_safety_check_on_unknown_patient_gives_404(client, pharmacist_h):
    r = client.post("/safety/check", json={"patient_id": 99999}, headers=pharmacist_h)
    assert r.status_code == 404