"""
Seeds the local brand table with common French / Tunisian brand names.

Run from the backend folder (venv active, Docker running, internet on):
    python -m scripts.seed_brands

Each entry is only stored if RxNorm confirms EVERY ingredient exactly; the others are listed at the end.
The list is a starting point: a pharmacist must verify it before any real use.
Re-running is safe (existing brands are skipped).
"""
from app.database import SessionLocal
import app.models  # noqa: F401  (registers all tables)
from app.models.drug_brand import DrugBrand
from app.services import rxnav
from app.services.brands import normalize_brand_key
from app.services.drug_normalizer import _normalize_via_rxnav

# brand -> ingredients (separated by ";"), written with the names RxNorm uses
BRANDS: dict[str, str] = {
    "Doliprane": "acetaminophen",
    "Efferalgan": "acetaminophen",
    "Dafalgan": "acetaminophen",
    "Panadol": "acetaminophen",
    "Perfalgan": "acetaminophen",
    "Augmentin": "amoxicillin;clavulanate",
    "Clamoxyl": "amoxicillin",
    "Amoxil": "amoxicillin",
    "Bactrim": "sulfamethoxazole;trimethoprim",
    "Zithromax": "azithromycin",
    "Flagyl": "metronidazole",
    "Ciflox": "ciprofloxacin",
    "Glucophage": "metformin",
    "Diamicron": "gliclazide",
    "Januvia": "sitagliptin",
    "Coumadine": "warfarin",
    "Kardegic": "aspirin",
    "Aspegic": "aspirin",
    "Plavix": "clopidogrel",
    "Xarelto": "rivaroxaban",
    "Eliquis": "apixaban",
    "Lovenox": "enoxaparin",
    "Voltarene": "diclofenac",
    "Brufen": "ibuprofen",
    "Advil": "ibuprofen",
    "Nurofen": "ibuprofen",
    "Solupred": "prednisolone",
    "Cortancyl": "prednisone",
    "Ventoline": "albuterol",
    "Lasilix": "furosemide",
    "Amlor": "amlodipine",
    "Tenormine": "atenolol",
    "Cozaar": "losartan",
    "Triatec": "ramipril",
    "Coversyl": "perindopril",
    "Zestril": "lisinopril",
    "Tahor": "atorvastatin",
    "Zocor": "simvastatin",
    "Crestor": "rosuvastatin",
    "Inexium": "esomeprazole",
    "Mopral": "omeprazole",
    "Zyloric": "allopurinol",
    "Levothyrox": "levothyroxine",
    "Seroplex": "escitalopram",
    "Deroxat": "paroxetine",
    "Xanax": "alprazolam",
    "Valium": "diazepam",
    "Lexomil": "bromazepam",
    "Rovamycine": "spiramycin",


        # Arabic generic names (aliases). RxNorm cannot read Arabic, so these are the only way Arabic text is understood.
    "باراسيتامول": "acetaminophen",
    "أموكسيسيلين": "amoxicillin",
    "ايبوبروفين": "ibuprofen",
    "اسبرين": "aspirin",
    "ميتفورمين": "metformin",
    "وارفارين": "warfarin",
    "اوميبرازول": "omeprazole",
    "اتورفاستاتين": "atorvastatin",
    "املوديبين": "amlodipine",
}


def main() -> None:
    db = SessionLocal()
    added, existing, skipped = 0, 0, []
    try:
        for display, ingredients in BRANDS.items():
            key = normalize_brand_key(display)
            if db.query(DrugBrand).filter(DrugBrand.brand == key).first():
                existing += 1
                continue
            bad = []
            for name in ingredients.split(";"):
                try:
                    match_type, drugs = _normalize_via_rxnav(db, name)
                except rxnav.RxNavError as exc:
                    print(f"RxNorm unreachable ({exc}). Check your internet and retry.")
                    return
                if match_type != "exact" or not drugs:
                    bad.append(name)
            if bad:
                skipped.append(f"{display} (RxNorm does not know: {', '.join(bad)})")
                continue
            db.add(DrugBrand(brand=key, display_name=display, ingredients=ingredients,
                             source="local_mapping", notes="seeded; pharmacist verification pending"))
            db.commit()
            added += 1
    finally:
        db.close()
    print(f"Added {added}, already present {existing}, skipped {len(skipped)}")
    for line in skipped:
        print("  skipped:", line)


if __name__ == "__main__":
    main()