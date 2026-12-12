"""
Imports a sample of SYNTHETIC patients from the official Synthea CSV download
(public domain, https://synthea.mitre.org/downloads) into PharmaSafe.

Run from the backend folder (venv active, Docker running, internet on):
    python -m scripts.import_synthea              (dry run: writes nothing)
    python -m scripts.import_synthea --commit     (really writes)

Raw CSV files go in data/synthea/ (git-ignored). Every imported row is marked source="import:synthea".
Re-running is safe: a patient with the same first name, last name and birth date is skipped.
"""
import argparse
import csv
import random
import re
import time
from collections import defaultdict
from datetime import date
from pathlib import Path

import app.models  # noqa: F401  (registers all tables)
from app.database import SessionLocal
from app.models.allergy import Allergy, AllergySeverity
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent, MedicationEventType
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem, PrescriptionStatus
from app.services import rxnav

SOURCE = "import:synthea"
DATA_DIR = Path("data/synthea")
MAX_BIRTH_YEAR = 2001  # the sample is dated 2020: keep adults only
MIN_ACTIVE_MEDS = 2
RXNAV_DELAY_SECONDS = 0.2

_SNOMED_SUFFIX = re.compile(r"\s*\((substance|organism|finding|disorder|situation)\)\s*$", re.IGNORECASE)
_DIGITS = re.compile(r"\d+")
_SEVERITY = {
    "MILD": AllergySeverity.mild,
    "MODERATE": AllergySeverity.moderate,
    "SEVERE": AllergySeverity.severe,
}

_ingredient_cache: dict[str, list[rxnav.Concept]] = {}


def read_csv(name: str) -> list[dict]:
    with open(DATA_DIR / name, newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def to_date(text: str) -> date:
    return date.fromisoformat(text[:10])


def clean_name(text: str) -> str:
    return _DIGITS.sub("", text or "").strip()


def clean_label(text: str) -> str:
    return _SNOMED_SUFFIX.sub("", text or "").strip()


def ingredients_for(code: str) -> list[rxnav.Concept]:
    if code not in _ingredient_cache:
        time.sleep(RXNAV_DELAY_SECONDS)
        _ingredient_cache[code] = rxnav.resolve_to_ingredients(code)
    return _ingredient_cache[code]


def get_or_create_medication(db, row: dict, local: dict[str, Medication], stats: dict) -> Medication:
    description = row["DESCRIPTION"].strip()[:255]
    if description in local:
        return local[description]
    existing = db.query(Medication).filter(Medication.name == description, Medication.source == SOURCE).first()
    if existing:
        local[description] = existing
        return existing

    real = [c for c in ingredients_for(row["CODE"]) if c.tty == "IN"]
    normalized_name, rxnorm_code = None, None
    if len(real) == 1:
        normalized_name, rxnorm_code = real[0].name, real[0].rxcui
        stats["med_single_ingredient"] += 1
    elif len(real) > 1:
        normalized_name = " / ".join(c.name for c in real)
        stats["med_multi_ingredient"] += 1
    else:
        stats["med_unresolved"] += 1

    medication = Medication(
        name=description,
        normalized_name=normalized_name,
        rxnorm_code=rxnorm_code,
        source=SOURCE,
    )
    db.add(medication)
    db.flush()
    local[description] = medication
    stats["med_new"] += 1
    return medication


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--commit", action="store_true", help="really write to the database")
    parser.add_argument("--count", type=int, default=30)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    patients = read_csv("patients.csv")
    meds_by_patient: dict[str, list[dict]] = defaultdict(list)
    for row in read_csv("medications.csv"):
        meds_by_patient[row["PATIENT"]].append(row)
    allergies_by_patient: dict[str, list[dict]] = defaultdict(list)
    for row in read_csv("allergies.csv"):
        allergies_by_patient[row["PATIENT"]].append(row)

    candidates = []
    for p in sorted(patients, key=lambda r: r["Id"]):
        if p["DEATHDATE"]:
            continue
        if int(p["BIRTHDATE"][:4]) > MAX_BIRTH_YEAR:
            continue
        active = [m for m in meds_by_patient[p["Id"]] if not m["STOP"]]
        if len(active) >= MIN_ACTIVE_MEDS:
            candidates.append(p)

    chosen = random.Random(args.seed).sample(candidates, min(args.count, len(candidates)))
    print(f"Candidates: {len(candidates)}. Selected: {len(chosen)} (seed {args.seed}).")

    stats = defaultdict(int)
    local_medications: dict[str, Medication] = {}
    db = SessionLocal()
    try:
        for p in chosen:
            first, last = clean_name(p["FIRST"]), clean_name(p["LAST"])
            dob = to_date(p["BIRTHDATE"])
            exists = (
                db.query(Patient)
                .filter(Patient.first_name == first, Patient.last_name == last, Patient.date_of_birth == dob)
                .first()
            )
            if exists:
                stats["patient_skipped_existing"] += 1
                continue

            patient = Patient(first_name=first, last_name=last, date_of_birth=dob, sex=p["GENDER"] or None, source="import:synthea")
            db.add(patient)
            db.flush()
            stats["patient_new"] += 1

            seen_substances: set[str] = set()
            for a in allergies_by_patient[p["Id"]]:
                if a["STOP"]:
                    continue
                substance = clean_label(a["DESCRIPTION"])
                if not substance or substance.lower() in seen_substances:
                    continue
                seen_substances.add(substance.lower())
                reactions = [clean_label(a[k]) for k in ("DESCRIPTION1", "DESCRIPTION2") if a.get(k)]
                db.add(
                    Allergy(
                        patient_id=patient.id,
                        substance=substance[:255],
                        reaction_description="; ".join(reactions) or None,
                        severity=_SEVERITY.get((a.get("SEVERITY1") or "").upper(), AllergySeverity.unknown),
                        source=SOURCE,
                    )
                )
                stats["allergy_new"] += 1

            rows = meds_by_patient[p["Id"]]
            active_ids: set[int] = set()
            active_starts: list[date] = []
            for m in rows:
                medication = get_or_create_medication(db, m, local_medications, stats)
                start = to_date(m["START"])
                db.add(
                    MedicationEvent(
                        patient_id=patient.id,
                        medication_id=medication.id,
                        event_type=MedicationEventType.started,
                        event_date=start,
                        source=SOURCE,
                    )
                )
                stats["event_new"] += 1
                if m["STOP"]:
                    db.add(
                        MedicationEvent(
                            patient_id=patient.id,
                            medication_id=medication.id,
                            event_type=MedicationEventType.stopped,
                            event_date=to_date(m["STOP"]),
                            source=SOURCE,
                        )
                    )
                    stats["event_new"] += 1
                else:
                    active_starts.append(start)
                    if medication.id not in active_ids:
                        active_ids.add(medication.id)

            if active_ids:
                prescription = Prescription(
                    patient_id=patient.id,
                    issued_date=min(active_starts),
                    status=PrescriptionStatus.draft,
                    source=SOURCE,
                )
                db.add(prescription)
                db.flush()
                stats["prescription_new"] += 1
                raw_by_id = {med.id: name for name, med in local_medications.items()}
                for medication_id in sorted(active_ids):
                    db.add(
                        PrescriptionItem(
                            prescription_id=prescription.id,
                            medication_id=medication_id,
                            raw_text=raw_by_id.get(medication_id),
                        )
                    )
                    stats["item_new"] += 1

            print(f"  {first} {last} ({dob}): {len(rows)} medication rows, {len(seen_substances)} allergies")

        if args.commit:
            db.commit()
            print("\nCOMMITTED to the database.")
        else:
            db.rollback()
            print("\nDRY RUN: nothing was saved. Re-run with --commit to write.")
    except rxnav.RxNavError as exc:
        db.rollback()
        print(f"RxNorm unreachable ({exc}). Nothing was saved. Check your internet and retry.")
        return
    finally:
        db.close()

    print("Summary:")
    for key in sorted(stats):
        print(f"  {key}: {stats[key]}")


if __name__ == "__main__":
    main()