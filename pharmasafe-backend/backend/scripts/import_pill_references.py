"""
Builds the pill reference image base (cahier 6.1) from the images downloaded by scripts/download_c3pi.py.

For each reference image of the manifest:
  1. the NDC is linked to RxNorm through RxNav (ndcstatus; answers cached in data/c3pi/ndc_rxnav.json),
  2. the RxNav ruler and caption are cropped away and the pill is localised (app/services/pill_preprocess.py),
  3. the pretrained model computes a vector (app/services/pill_recognition.py),
  4. with --commit, the row is written to pill_reference_images (updated if the same image and model exist).

Query photos (dev/test) are NEVER imported: they are kept for the evaluation.

Usage (from the backend folder, venv active, PostgreSQL on):
    python -m scripts.import_pill_references --limit 20     # dry run on 20 images: nothing is written
    python -m scripts.import_pill_references --commit       # write every downloaded reference image
"""
import argparse
import csv
import json
from datetime import date
from pathlib import Path

from PIL import Image

ROOT = Path("data/c3pi")
CACHE = ROOT / "ndc_rxnav.json"
SOURCE_NAME = "import:c3pi"
BATCH = 16


def load_references() -> list[dict]:
    with open(ROOT / "manifest.csv", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["role"] == "reference"]
    return [r for r in rows if (ROOT / r["local_path"]).exists()]


def link_ndcs(ndcs: list[str]) -> dict[str, dict]:
    """ndc11 -> {"rxcui", "name", "status"}; cached so RxNav is asked once per NDC."""
    from app.services.rxnav import RxNavError, ndc_status

    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    asked = 0
    for ndc in ndcs:
        if ndc in cache:
            continue
        try:
            rxcui, name, status = ndc_status(ndc)
        except RxNavError as exc:
            print(f"RxNav failed for NDC {ndc} ({exc}); it stays unlinked this run")
            continue
        cache[ndc] = {"rxcui": rxcui, "name": name, "status": status}
        asked += 1
        if asked % 50 == 0:
            CACHE.write_text(json.dumps(cache, indent=0), encoding="utf-8")
            print(f"RxNav: {asked} NDCs asked", flush=True)
    CACHE.write_text(json.dumps(cache, indent=0), encoding="utf-8")
    return cache


def register_source(db) -> None:
    from app.models.source import Source

    row = db.query(Source).filter(Source.name == SOURCE_NAME).first() or Source(name=SOURCE_NAME)
    row.description = (
        "Pill reference images from the NLM Computational Photography Project for Pill Identification (C3PI), "
        "RxNav layout images (MC_API_RXNAV_V1.3). Vectors computed locally with a pretrained vision model."
    )
    row.url = "https://data.lhncbc.nlm.nih.gov/public/Pills/"
    row.licence = "US Government work (National Library of Medicine), public domain in the United States"
    row.retrieved_on = date.today()
    row.notes = (
        "Archive no longer updated (project ended 2018). NDCs linked to RxNorm with RxNav ndcstatus. "
        "Matches are possible matches for pharmacist verification, never identifications."
    )
    db.add(row)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the pill reference image base.")
    parser.add_argument("--commit", action="store_true", help="write to the database (default: dry run)")
    parser.add_argument("--limit", type=int, help="process only the first N reference images")
    args = parser.parse_args()

    import app.models  # noqa: F401  (registers every table)
    from app.database import SessionLocal
    from app.models.pill_image import PillReferenceImage
    from app.services.pill_preprocess import prepare_reference
    from app.services.pill_recognition import MODEL_NAME, embed

    references = load_references()
    if args.limit is not None:
        references = references[: args.limit]
    print(f"Reference images on disk: {len(references)}")
    links = link_ndcs(sorted({r["ndc11"] for r in references}))
    linked = sum(1 for r in references if (links.get(r["ndc11"]) or {}).get("rxcui"))
    print(f"Linked to an RxNorm concept: {linked} of {len(references)}")

    db = SessionLocal()
    written = not_localized = 0
    try:
        for start in range(0, len(references), BATCH):
            batch = references[start : start + BATCH]
            prepared = []
            for r in batch:
                with Image.open(ROOT / r["local_path"]) as im:
                    p = prepare_reference(im)
                not_localized += not p.localized
                prepared.append(p.image)
            vectors = embed(prepared)
            if args.commit:
                for r, vector in zip(batch, vectors):
                    link = links.get(r["ndc11"]) or {}
                    row = (
                        db.query(PillReferenceImage)
                        .filter(PillReferenceImage.c3pi_path == r["c3pi_path"], PillReferenceImage.model == MODEL_NAME)
                        .first()
                    ) or PillReferenceImage(c3pi_path=r["c3pi_path"], model=MODEL_NAME)
                    row.ndc11, row.part, row.product_code = r["ndc11"], int(r["part"]), r["ndc11"][:9]
                    row.name, row.image_path = r["name"], r["local_path"]
                    row.rxcui, row.rxnorm_name = link.get("rxcui"), link.get("name")
                    row.embedding, row.source, row.confidence = vector, SOURCE_NAME, None
                    db.add(row)
                    written += 1
            print(f"{min(start + BATCH, len(references))}/{len(references)} embedded", flush=True)
        if args.commit:
            register_source(db)
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    print(f"Pill not located (whole photo area used): {not_localized} of {len(references)}")
    if args.commit:
        print(f"Written or updated: {written} rows for model {MODEL_NAME}")
    else:
        print("DRY RUN: nothing was written. Add --commit to write.")


if __name__ == "__main__":
    main()
