import pytest

from app.services.safety import NON_DRUG_ALLERGENS, clean_drug_text


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("1 ML medroxyprogesterone acetate 150 MG/ML Injection", "medroxyprogesterone acetate"),
        ("NDA020800 0.3 ML Epinephrine 1 MG/ML Auto-Injector", "Epinephrine"),
        (
            "60 ACTUAT Fluticasone propionate 0.25 MG/ACTUAT / salmeterol 0.05 MG/ACTUAT Dry Powder Inhaler",
            "Fluticasone propionate",
        ),
        ("Warfarin 5 mg once daily", "Warfarin"),
        ("Acetaminophen 325 MG / Oxycodone Hydrochloride 10 MG Oral Tablet", "Acetaminophen"),
        ("diphenhydrAMINE Hydrochloride 25 MG Oral Tablet", "diphenhydrAMINE Hydrochloride"),
    ],
)
def test_clean_drug_text_keeps_the_drug_name(raw, expected):
    assert clean_drug_text(raw) == expected


def test_clean_drug_text_handles_empty_input():
    assert clean_drug_text("") == ""
    assert clean_drug_text(None) == ""


@pytest.mark.parametrize("substance", ["latex", "mold", "peanut", "house dust mite", "bee venom"])
def test_non_drug_allergens_are_listed(substance):
    assert substance in NON_DRUG_ALLERGENS


@pytest.mark.parametrize("substance", ["aspirin", "penicillin v", "lisinopril", "cefdinir"])
def test_drug_allergies_are_not_filtered_out(substance):
    assert substance not in NON_DRUG_ALLERGENS