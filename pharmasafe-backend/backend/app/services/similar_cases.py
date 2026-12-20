"""
Phase D (cahier 6.8): similar-case retrieval over medication profiles.

A profile is the set of ingredients a patient EVER had (a 'started' event or a prescription item).
It becomes a bag-of-ingredients vector: one slot per ingredient (1 = had it, 0 = did not).
This is NOT a neural embedding.

Two variants, so that RQ3 (graph + vector against vector alone) can be measured later:
  - "ingredients":         ingredient slots only.
  - "ingredients_classes": the same slots plus one slot per drug class (from drug_class_members).

Only STORED rxnorm codes are used (no RxNav call, no write to `drugs`). Nothing here is a diagnosis.
"""
from collections import defaultdict
from datetime import datetime, timezone
from statistics import median

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.drug import Drug
from app.models.drug_class import DrugClass, DrugClassMember
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent, MedicationEventType
from app.models.patient import Patient
from app.models.prescription import Prescription, PrescriptionItem
from app.models.profile_embedding import PatientProfileEmbedding, ProfileVocabulary

VARIANT_INGREDIENTS = "ingredients"
VARIANT_CLASSES = "ingredients_classes"
VARIANTS = (VARIANT_INGREDIENTS, VARIANT_CLASSES)
SOURCE_TAG = "computed:bag_of_ingredients"


def ingredient_profiles(db: Session, patient_id: int | None = None) -> tuple[dict[int, set[int]], int, int]:
    """
    Returns (profiles, pairs_total, pairs_without_ingredient). With patient_id, only that patient is read.
    profiles: patient_id -> set of drugs.id (ingredients ever had).
    A (patient, medication) pair has no ingredient when the medication has no stored rxnorm_code that
    matches a row of `drugs`; such pairs are counted, never guessed.
    """
    started_q = db.query(MedicationEvent.patient_id, MedicationEvent.medication_id).filter(
        MedicationEvent.event_type == MedicationEventType.started
    )
    prescribed_q = db.query(Prescription.patient_id, PrescriptionItem.medication_id).join(
        Prescription, PrescriptionItem.prescription_id == Prescription.id
    )
    if patient_id is not None:
        started_q = started_q.filter(MedicationEvent.patient_id == patient_id)
        prescribed_q = prescribed_q.filter(Prescription.patient_id == patient_id)
    started = started_q.all()
    prescribed = prescribed_q.all()
    pairs = {(p, m) for p, m in started} | {(p, m) for p, m in prescribed}

    drug_of_medication = dict(
        db.query(Medication.id, Drug.id).join(Drug, Drug.rxcui == Medication.rxnorm_code).all()
    )

    profiles: dict[int, set[int]] = defaultdict(set)
    missing = 0
    for patient_id, medication_id in pairs:
        drug_id = drug_of_medication.get(medication_id)
        if drug_id is None:
            missing += 1
        else:
            profiles[patient_id].add(drug_id)
    return dict(profiles), len(pairs), missing


def class_map(db: Session, drug_ids: list[int]) -> dict[int, set[int]]:
    """drug id -> set of drug_classes.id, from the stored drug_class_members."""
    result: dict[int, set[int]] = defaultdict(set)
    if not drug_ids:
        return {}
    rows = (
        db.query(DrugClassMember.drug_id, DrugClassMember.drug_class_id)
        .filter(DrugClassMember.drug_id.in_(drug_ids))
        .all()
    )
    for drug_id, class_id in rows:
        result[drug_id].add(class_id)
    return dict(result)


def build_case_base(db: Session, apply: bool = False) -> dict:
    """
    Computes the case base. With apply=False (default) nothing is written: only the real numbers are returned.
    With apply=True a NEW vocabulary version is added (older versions are kept) together with one vector per
    patient and variant. Patients with no usable ingredient are not in the case base.
    """
    profiles, pairs_total, pairs_missing = ingredient_profiles(db)
    case_base = {pid: ids for pid, ids in profiles.items() if ids}
    drug_ids = sorted({d for ids in case_base.values() for d in ids})
    classes_of = class_map(db, drug_ids)
    class_ids = sorted({c for cs in classes_of.values() for c in cs})
    sizes = sorted(len(ids) for ids in case_base.values())

    summary = {
        "patients_total": db.query(func.count(Patient.id)).scalar(),
        "patients_in_case_base": len(case_base),
        "patient_medication_pairs_total": pairs_total,
        "patient_medication_pairs_without_ingredient": pairs_missing,
        "ingredient_slots": len(drug_ids),
        "class_slots": len(class_ids),
        "ingredients_without_class": sum(1 for d in drug_ids if not classes_of.get(d)),
        "ingredients_per_patient_min_median_max": (sizes[0], median(sizes), sizes[-1]) if sizes else None,
        "vocabulary_version_written": None,
    }
    if not apply or not case_base:
        return summary

    version = (db.query(func.max(ProfileVocabulary.version)).scalar() or 0) + 1
    drug_names = dict(db.query(Drug.id, Drug.name).filter(Drug.id.in_(drug_ids)).all())
    class_names = (
        dict(db.query(DrugClass.id, DrugClass.name).filter(DrugClass.id.in_(class_ids)).all()) if class_ids else {}
    )
    ingredient_position = {d: i for i, d in enumerate(drug_ids)}
    class_position = {c: len(drug_ids) + i for i, c in enumerate(class_ids)}
    now = datetime.now(timezone.utc)

    try:
        for d, position in ingredient_position.items():
            db.add(ProfileVocabulary(version=version, position=position, kind="ingredient",
                                     drug_id=d, label=drug_names[d]))
        for c, position in class_position.items():
            db.add(ProfileVocabulary(version=version, position=position, kind="class",
                                     drug_class_id=c, label=class_names[c]))

        for patient_id, ids in sorted(case_base.items()):
            ingredient_vector = [0.0] * len(drug_ids)
            for d in ids:
                ingredient_vector[ingredient_position[d]] = 1.0
            class_vector = [0.0] * len(class_ids)
            for d in ids:
                for c in classes_of.get(d, ()):
                    class_vector[class_position[c] - len(drug_ids)] = 1.0
            full_vector = ingredient_vector + class_vector

            for variant, vector in ((VARIANT_INGREDIENTS, ingredient_vector), (VARIANT_CLASSES, full_vector)):
                db.add(PatientProfileEmbedding(
                    patient_id=patient_id,
                    variant=variant,
                    vocabulary_version=version,
                    embedding=vector,
                    n_items=int(sum(vector)),
                    source=SOURCE_TAG,
                    confidence=None,  # a similarity score is not a confidence
                    computed_at=now,
                ))
        db.commit()
    except Exception:
        db.rollback()
        raise

    summary["vocabulary_version_written"] = version
    return summary

# --- search -----------------------------------------------------------------------------------------

def latest_version(db: Session, variant: str) -> int | None:
    """The newest vocabulary version that has stored vectors for this variant."""
    return (
        db.query(func.max(PatientProfileEmbedding.vocabulary_version))
        .filter(PatientProfileEmbedding.variant == variant)
        .scalar()
    )


def search_similar(db: Session, patient_id: int, variant: str = VARIANT_INGREDIENTS, k: int = 5) -> dict:
    """
    Finds the k stored profiles closest to the patient's CURRENT profile (cosine similarity, pgvector `<=>`).

    The query vector is rebuilt from today's data with the vocabulary of the newest version, so it does not
    depend on a stored vector that may be out of date. Ingredients the vocabulary does not know are returned
    in `not_in_vocabulary`, never dropped silently. The patient's own stored vector is excluded.

    Each match is explained: shared ingredients, ingredients only the case has, ingredients only the
    patient has and (variant ingredients_classes) shared classes. Read-only: nothing is written.
    """
    if variant not in VARIANTS:
        raise ValueError(f"unknown variant {variant!r}")
    result = {
        "variant": variant,
        "vocabulary_version": None,
        "query_ingredients": [],
        "not_in_vocabulary": [],
        "ingredients_without_rxnorm_link": 0,
        "status": "ok",
        "matches": [],
    }

    version = latest_version(db, variant)
    if version is None:
        result["status"] = "no_case_base"
        return result
    result["vocabulary_version"] = version

    vocabulary = (
        db.query(ProfileVocabulary)
        .filter(ProfileVocabulary.version == version)
        .order_by(ProfileVocabulary.position)
        .all()
    )
    ingredient_slots = [v for v in vocabulary if v.kind == "ingredient"]
    class_slots = [v for v in vocabulary if v.kind == "class"] if variant == VARIANT_CLASSES else []
    slots = ingredient_slots + class_slots
    position_of_drug = {v.drug_id: i for i, v in enumerate(ingredient_slots)}
    position_of_class = {v.drug_class_id: len(ingredient_slots) + i for i, v in enumerate(class_slots)}

    profiles, _, missing = ingredient_profiles(db, patient_id)
    own = profiles.get(patient_id, set())
    result["ingredients_without_rxnorm_link"] = missing
    names = dict(db.query(Drug.id, Drug.name).filter(Drug.id.in_(own)).all()) if own else {}
    result["query_ingredients"] = sorted(names[d] for d in own if d in position_of_drug)
    result["not_in_vocabulary"] = sorted(names[d] for d in own if d not in position_of_drug)

    query = [0.0] * len(slots)
    for d in own:
        if d in position_of_drug:
            query[position_of_drug[d]] = 1.0
    if class_slots:
        for classes in class_map(db, sorted(own)).values():
            for c in classes:
                if c in position_of_class:
                    query[position_of_class[c]] = 1.0
    if not any(query):
        # Cosine similarity is undefined for an empty profile: no search, and say why.
        result["status"] = "empty_profile"
        return result

    distance = PatientProfileEmbedding.embedding.cosine_distance(query)
    rows = (
        db.query(PatientProfileEmbedding, Patient, distance.label("distance"))
        .join(Patient, Patient.id == PatientProfileEmbedding.patient_id)
        .filter(
            PatientProfileEmbedding.variant == variant,
            PatientProfileEmbedding.vocabulary_version == version,
            PatientProfileEmbedding.patient_id != patient_id,
        )
        .order_by(distance, PatientProfileEmbedding.patient_id)
        .limit(k)
        .all()
    )

    query_set = {i for i, x in enumerate(query) if x}
    today = datetime.now(timezone.utc).date()
    for embedding, case, dist in rows:
        case_set = {i for i, x in enumerate(embedding.embedding) if x}

        def labels(positions: set[int], kind: str) -> list[str]:
            return sorted(slots[i].label for i in positions if slots[i].kind == kind)

        age = None
        if case.date_of_birth:
            dob = case.date_of_birth
            age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
        result["matches"].append({
            "case_patient_id": case.id,
            "sex": case.sex,
            "age_years": age,
            "similarity": round(1.0 - float(dist), 4),
            "shared_ingredients": labels(query_set & case_set, "ingredient"),
            "only_in_case": labels(case_set - query_set, "ingredient"),
            "only_in_patient": labels(query_set - case_set, "ingredient"),
            "shared_classes": labels(query_set & case_set, "class"),
            "computed_at": embedding.computed_at,
        })
    return result
