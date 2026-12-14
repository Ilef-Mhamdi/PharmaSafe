"""
Imports selected sections of official drug labels from DailyMed (NLM) for the ingredients
used by the medications in the database.

Usage (from the backend folder, venv active):
    python -m scripts.import_dailymed --limit 3              # dry run: nothing is written
    python -m scripts.import_dailymed --only metformin       # dry run for one ingredient
    python -m scripts.import_dailymed --commit               # write to the database

Downloads are cached in data/dailymed/ (git-ignored). Use --refresh to download again.
Label text is submitted to FDA by companies; NLM does not review it before publication.
"""
import argparse
import hashlib
import json
import re
import time
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path

import httpx

BASE_URL = "https://dailymed.nlm.nih.gov/dailymed/services/v2"
CACHE = Path("data/dailymed")
DELAY_SECONDS = 1.0
MAX_CANDIDATES = 6  # label files examined per search
SOURCE_NAME = "import:dailymed"
NS = "{urn:hl7-org:v3}"

LABEL_TYPES = (("34391-3", "human prescription"), ("34390-5", "human over-the-counter"))
BOXED = "34066-1"
SECTIONS = {
    "34067-9": "Indications and usage",
    BOXED: "Boxed warning",
    "34070-3": "Contraindications",
    "43685-7": "Warnings and precautions",
    "34071-1": "Warnings",
    "42232-9": "Precautions",
    "34072-9": "General precautions",
    "34084-4": "Adverse reactions",
    "34073-7": "Drug interactions",
    # over-the-counter "Drug Facts" warnings
    "50570-1": "Do not use",
    "50569-3": "Ask a doctor before use",
    "50568-5": "Ask a doctor or pharmacist before use",
    "50567-7": "When using this product",
    "50566-9": "Stop use and ask a doctor",
}
# Dosage forms: words found in our medication names, words found in a label title, SPL route names.
FORMS = {
    "inhalation": (("inhaler",), ("INHAL", "AEROSOL"), ("RESPIRATORY (INHALATION)",)),
    "injection": (("inject", "syringe"), ("INJECT",), ("INTRAVENOUS", "SUBCUTANEOUS", "INTRAMUSCULAR")),
    "transdermal": (("transdermal",), ("PATCH", "TRANSDERMAL"), ("TRANSDERMAL",)),
    "intrauterine": (("intrauterine",), ("INTRAUTERINE",), ("INTRAUTERINE",)),
    "implant": (("implant",), ("IMPLANT",), ("SUBCUTANEOUS",)),
    "oral": (("tablet", "capsule", "oral", "day pack"), ("TABLET", "CAPSULE", "ORAL", "CHEWABLE", "LOZENGE"), ("ORAL",)),
}
# Reviewed by hand after a dry run: the ingredient and route match, but the product is a different one
# from what our records use, so its warnings could mislead.
EXCLUDED_TITLES = {
    "alteplase": ("CATHFLO",),  # catheter clearance product; our records hold the 100 mg injection
    "aspirin": ("DURLAZA",),  # extended-release prescription capsule
    "norethindrone": ("ACETATE",),  # norethindrone acetate; our records hold a norethindrone-only pack
    "paclitaxel": ("BOUND",),  # albumin/protein-bound paclitaxel is not interchangeable with paclitaxel
    "pregabalin": ("EXTENDED RELEASE",),  # our records hold the capsule
}
BLOCKS = {"paragraph", "item", "list", "table", "tr", "caption", "br"}

downloaded_bytes = 0


def fetch(url: str, params: dict | None, suffix: str, refresh: bool) -> Path:
    """Returns the cached file for this request, downloading it first if needed."""
    global downloaded_bytes
    key = url + json.dumps(params or {}, sort_keys=True)
    path = CACHE / (hashlib.sha1(key.encode()).hexdigest() + suffix)
    if path.exists() and not refresh:
        return path
    for attempt in range(1, 4):
        time.sleep(DELAY_SECONDS * attempt)
        try:
            response = httpx.get(url, params=params, timeout=60.0, follow_redirects=True)
            response.raise_for_status()
            break
        except httpx.HTTPError:
            if attempt == 3:
                raise
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_bytes(response.content)
    downloaded_bytes += len(response.content)
    return path


def search(params: dict, refresh: bool) -> list[dict]:
    path = fetch(f"{BASE_URL}/spls.json", {**params, "pagesize": 100}, ".json", refresh)
    return json.loads(path.read_bytes()).get("data") or []


def form_of(medication_name: str) -> str | None:
    """Dosage form written in a medication name, or None when the name does not say."""
    text = medication_name.lower()
    return next((form for form, (words, _, _) in FORMS.items() if any(w in text for w in words)), None)


def title_has_form(title: str, form: str) -> bool:
    return any(word in title.upper().split("[")[0] for word in FORMS[form][1])


def published(item: dict) -> date:
    try:
        return datetime.strptime(item.get("published_date", ""), "%b %d, %Y").date()
    except ValueError:
        return date.min


def rank(results: list[dict], form: str, excluded: tuple[str, ...] = ()) -> list[dict]:
    """Drops obvious combinations and excluded products; titles of the wanted form first, then the most recently published."""
    kept = []
    for item in results:
        product = item.get("title", "").upper().split("[")[0]
        if " AND " in product or " / " in product or any(word in product for word in excluded):
            continue
        kept.append(item)
    kept.sort(key=lambda i: (published(i), i.get("setid", "")), reverse=True)
    return sorted(kept, key=lambda i: not title_has_form(i.get("title", ""), form))


def _attr(element, path: str, name: str = "value") -> str | None:
    found = element.find(path)
    return None if found is None else found.get(name)


def product_facts(root) -> tuple[list[set[str]], set[str], bool]:
    """(names of each distinct active substance, routes, unapproved?)"""
    substances: dict[str, set[str]] = {}
    for ingredient in root.iter(f"{NS}ingredient"):
        if not (ingredient.get("classCode") or "").startswith("ACT"):
            continue
        substance = ingredient.find(f"{NS}ingredientSubstance")
        if substance is None:
            continue
        names = {(n.text or "").strip().lower() for n in substance.iter(f"{NS}name")}
        main = (substance.findtext(f"{NS}name") or "").strip().lower()
        substances.setdefault(main, set()).update(names)
    routes = {(r.get("displayName") or "").upper() for r in root.iter(f"{NS}routeCode")}
    unapproved = any(
        "unapproved" in (code.get("displayName") or "").lower()
        for approval in root.iter(f"{NS}approval")
        for code in approval.findall(f"{NS}code")
    )
    return list(substances.values()), routes, unapproved


def is_single_ingredient(substances: list[set[str]], ingredient: str) -> bool:
    """One active substance only, whose name (or active moiety) starts with our ingredient."""
    if len(substances) != 1:
        return False
    wanted = ingredient.lower()
    return any(name == wanted or name.startswith(wanted + " ") for name in substances[0])


def _render(element, out: list[str]) -> None:
    tag = element.tag.replace(NS, "")
    if tag in BLOCKS:
        out.append("\n")
    if tag == "item":
        out.append("- ")
    if element.text:
        out.append(re.sub(r"\s+", " ", element.text))
    for child in element:
        _render(child, out)
        if child.tail:
            out.append(re.sub(r"\s+", " ", child.tail))
    if tag in ("td", "th"):
        out.append(" | ")
    if tag in BLOCKS:
        out.append("\n")


def section_text(section, top: bool = True) -> str:
    """Text of a section including its subsections."""
    out: list[str] = []
    title = section.find(f"{NS}title")
    if not top and title is not None:
        out.append("\n")
        _render(title, out)
        out.append("\n")
    body = section.find(f"{NS}text")
    if body is not None:
        _render(body, out)
    for child in section.findall(f"{NS}component/{NS}section"):
        out.append("\n" + section_text(child, top=False) + "\n")
    lines = (re.sub(r" {2,}", " ", line).strip() for line in "".join(out).split("\n"))
    return "\n".join(line for line in lines if line not in ("", "-"))


def extract_sections(root) -> list[dict]:
    found: list[dict] = []

    def walk(section, inside: bool) -> None:
        code = _attr(section, f"{NS}code", "code")
        # A boxed warning is kept on its own even when nested inside another kept section.
        take = code in SECTIONS and (not inside or code == BOXED)
        if take:
            text = section_text(section)
            if text:
                title = section.find(f"{NS}title")
                heading = " ".join("".join(title.itertext()).split()) if title is not None else ""
                found.append({"code": code, "title": heading or SECTIONS[code], "text": text})
        for child in section.findall(f"{NS}component/{NS}section"):
            walk(child, inside or take)

    body = f"{NS}component/{NS}structuredBody/{NS}component/{NS}section"
    for section in root.findall(body):
        walk(section, False)
    return found


def parse_date(value: str | None) -> date | None:
    try:
        return datetime.strptime((value or "")[:8], "%Y%m%d").date()
    except ValueError:
        return None


def parse_label(path: Path, item: dict, label_type: str, method: str, root) -> dict:
    return {
        "set_id": item["setid"],
        "version": int(_attr(root, f"{NS}versionNumber") or item.get("spl_version") or 0),
        "effective_time": parse_date(_attr(root, f"{NS}effectiveTime")),
        "label_title": item.get("title", "")[:500],
        "label_type": label_type,
        "match_method": method,
        "retrieved_at": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc),
        "sections": extract_sections(root),
    }


def find_label(name: str, rxcui: str, form: str, refresh: bool) -> dict | None:
    """
    Prescription before over-the-counter, RxCUI before name. Returns the first label whose route
    matches the form we use; otherwise the first suitable label, marked form_matched=False.
    """
    fallback = None
    excluded = EXCLUDED_TITLES.get(name.lower(), ())
    for doctype, label_type in LABEL_TYPES:
        for method, params in (("rxcui", {"rxcui": rxcui}), ("name", {"drug_name": name, "name_type": "g"})):
            results = rank(search({**params, "doctype": doctype}, refresh), form, excluded)
            for item in results[:MAX_CANDIDATES]:
                # Titles of the wanted form come first: once a fallback exists, others are not worth a download.
                if fallback and not title_has_form(item.get("title", ""), form):
                    break
                path = fetch(f"{BASE_URL}/spls/{item['setid']}.xml", None, ".xml", refresh)
                root = ET.fromstring(path.read_bytes())
                substances, routes, unapproved = product_facts(root)
                if unapproved or not is_single_ingredient(substances, name):
                    continue
                label = parse_label(path, item, label_type, method, root)
                if not label["sections"]:
                    continue
                label["form_matched"] = bool(routes & set(FORMS[form][2]))
                if label["form_matched"]:
                    return label
                fallback = fallback or label
    return fallback


def ingredients_in_scope(db):
    """
    Ingredients of our medications, using only links already stored (no RxNav call, no write).
    Also returns, per ingredient, the dosage form our records use most (oral when not stated).
    """
    from app.models.drug import Drug, DrugSynonym
    from app.models.medication import Medication
    from app.models.medication_event import MedicationEvent
    from app.models.prescription import PrescriptionItem

    parts: dict[str, Counter] = {}
    for med in db.query(Medication).all():
        uses = 1
        uses += db.query(MedicationEvent).filter(MedicationEvent.medication_id == med.id).count()
        uses += db.query(PrescriptionItem).filter(PrescriptionItem.medication_id == med.id).count()
        form = form_of(med.name or "")
        for part in (med.normalized_name or med.name or "").split(" / "):
            counts = parts.setdefault(part.strip().lower(), Counter())
            if form:
                counts[form] += uses
    for junk in ("", "string", "inert ingredients"):
        parts.pop(junk, None)

    drugs: dict[int, object] = {}
    forms: dict[int, Counter] = {}
    unmatched: list[str] = []
    for part in sorted(parts):
        matches = db.query(Drug).filter(Drug.name.ilike(part.replace("%", "").replace("_", ""))).all()
        matches += [s.drug for s in db.query(DrugSynonym).filter(DrugSynonym.term == part).all()]
        if not matches:
            unmatched.append(part)
        for drug in {m.id: m for m in matches}.values():
            drugs[drug.id] = drug
            forms.setdefault(drug.id, Counter()).update(parts[part])
    wanted = {i: (c.most_common(1)[0][0] if c else "oral") for i, c in forms.items()}
    return sorted(drugs.values(), key=lambda d: d.name.lower()), wanted, unmatched


def save_label(db, drug_id: int, label: dict) -> None:
    from app.models.drug_label import DrugLabel

    db.query(DrugLabel).filter(DrugLabel.drug_id == drug_id).delete()
    common = {k: v for k, v in label.items() if k not in ("sections", "form_matched")}
    for position, section in enumerate(label["sections"], start=1):
        db.add(
            DrugLabel(
                drug_id=drug_id,
                position=position,
                section_code=section["code"],
                section_title=section["title"],
                text=section["text"],
                source=SOURCE_NAME,
                **common,
            )
        )


def save_source(db) -> None:
    from app.models.source import Source

    row = db.query(Source).filter(Source.name == SOURCE_NAME).first() or Source(name=SOURCE_NAME)
    row.description = "Selected sections of drug labels (SPL) published on DailyMed by the National Library of Medicine."
    row.url = "https://dailymed.nlm.nih.gov/dailymed/"
    row.licence = "US government works not copyrighted in US; company content may be protected; data.gov lists ODbL. See notes."
    row.retrieved_on = date.today()
    row.notes = (
        "Source: National Library of Medicine. NLM web policies (https://nlm.nih.gov/web_policies.html): works "
        "produced by the US government are not subject to copyright in the US; content contributed by companies "
        "may be protected. Labelling is submitted to FDA by companies and NLM does not review it before "
        "publication. The data.gov entry for DailyMed lists ODbL "
        "(http://opendefinition.org/licenses/odc-odbl/). Not reviewed for reuse beyond this academic project."
    )
    db.add(row)


def main() -> None:
    parser = argparse.ArgumentParser(description="Import DailyMed label sections.")
    parser.add_argument("--commit", action="store_true", help="write to the database (default: dry run)")
    parser.add_argument("--limit", type=int, help="process only the first N ingredients")
    parser.add_argument("--only", action="append", help="process only this ingredient (can be repeated)")
    parser.add_argument("--refresh", action="store_true", help="ignore the download cache")
    args = parser.parse_args()

    import app.models  # noqa: F401  (registers every table)
    from app.database import SessionLocal

    db = SessionLocal()
    imported, skipped, failed, other_form = [], [], [], []
    try:
        drugs, forms, unmatched = ingredients_in_scope(db)
        print(f"Ingredients in scope: {len(drugs)} | names not linked to an ingredient: {len(unmatched)} {unmatched}")
        if args.only:
            wanted = {n.lower() for n in args.only}
            drugs = [d for d in drugs if d.name.lower() in wanted]
        if args.limit is not None:
            drugs = drugs[: args.limit]

        for number, drug in enumerate(drugs, start=1):
            prefix = f"[{number}/{len(drugs)}] {drug.name}:"
            try:
                label = find_label(drug.name, drug.rxcui, forms[drug.id], args.refresh)
            except (httpx.HTTPError, ET.ParseError, ValueError, KeyError) as exc:
                failed.append(drug.name)
                print(f"{prefix} FAILED ({type(exc).__name__}: {exc})")
                continue
            if label is None:
                skipped.append(drug.name)
                print(f"{prefix} no suitable label")
                continue
            imported.append(label["match_method"])
            if not label["form_matched"]:
                other_form.append(drug.name)
            codes = ", ".join(s["code"] for s in label["sections"])
            print(f"{prefix} {label['label_title']}\n      {label['label_type']}, matched by {label['match_method']}, "
                  f"version {label['version']}, {label['effective_time']}, sections: {codes}\n"
                  f"      form we use: {forms[drug.id]}, label {'matches' if label['form_matched'] else 'DOES NOT match'}")
            if args.commit:
                save_label(db, drug.id, label)

        if args.commit and imported:
            save_source(db)
            db.commit()
    finally:
        db.close()

    print("\n=== Summary ===")
    print(f"Processed: {len(imported) + len(skipped) + len(failed)}")
    print(f"Label found: {len(imported)} (by rxcui: {imported.count('rxcui')}, by name: {imported.count('name')})")
    print(f"Label found but for another form: {len(other_form)} {other_form}")
    print(f"No suitable label: {len(skipped)} {skipped}")
    print(f"Failed: {len(failed)} {failed}")
    print(f"Downloaded this run: {downloaded_bytes / 1_000_000:.2f} MB")
    print("WRITTEN to the database." if args.commit and imported else "Nothing was written to the database.")


if __name__ == "__main__":
    main()
