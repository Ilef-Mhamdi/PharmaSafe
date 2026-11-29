"""
Loads the DDInter drug-drug interaction CSV files into the drug_interactions table.

Usage (from the backend folder, venv active):
    python -m scripts.import_ddinter data/ddinter

The folder must contain the files named ddinter_downloads_code_*.csv, with the columns
DDInterID_A, Drug_A, DDInterID_B, Drug_B, Level.

DDInter is licensed CC BY-NC-SA 4.0 (non-commercial, share-alike). Cite it in the thesis.
Running the script again replaces the previously imported DDInter rows.
"""
import csv
import sys
from pathlib import Path

from app.database import SessionLocal
from app.models.drug_interaction import DrugInteraction

REQUIRED_COLUMNS = {"DDInterID_A", "Drug_A", "DDInterID_B", "Drug_B", "Level"}
SEVERITY_RANK = {"unknown": 0, "minor": 1, "moderate": 2, "major": 3}
CHUNK = 5000


def normalize_severity(level: str) -> str:
    level = (level or "").strip().lower()
    return level if level in SEVERITY_RANK else "unknown"


def load_pairs(folder: Path) -> tuple[dict, int]:
    files = sorted(folder.glob("ddinter_downloads_code_*.csv"))
    if not files:
        raise SystemExit(f"No ddinter_downloads_code_*.csv files found in {folder}")

    pairs: dict[tuple[str, str], dict] = {}
    rows_read = 0
    for path in files:
        with path.open(newline="", encoding="utf-8-sig") as handle:
            reader = csv.DictReader(handle)
            missing = REQUIRED_COLUMNS - set(reader.fieldnames or [])
            if missing:
                raise SystemExit(f"{path.name}: missing columns {sorted(missing)}")
            for row in reader:
                rows_read += 1
                id_a, id_b = row["DDInterID_A"].strip(), row["DDInterID_B"].strip()
                name_a, name_b = row["Drug_A"].strip().lower(), row["Drug_B"].strip().lower()
                if not (id_a and id_b and name_a and name_b) or id_a == id_b:
                    continue
                # The same pair can appear in two files, in either order: store it once.
                if id_a > id_b:
                    id_a, id_b, name_a, name_b = id_b, id_a, name_b, name_a
                severity = normalize_severity(row["Level"])
                key = (id_a, id_b)
                existing = pairs.get(key)
                if existing is None or SEVERITY_RANK[severity] > SEVERITY_RANK[existing["severity"]]:
                    pairs[key] = {
                        "source": "ddinter",
                        "source_id_a": id_a,
                        "source_id_b": id_b,
                        "drug_a_name": name_a,
                        "drug_b_name": name_b,
                        "severity": severity,
                    }
    return pairs, rows_read


def main(folder_arg: str) -> None:
    pairs, rows_read = load_pairs(Path(folder_arg))
    db = SessionLocal()
    try:
        db.query(DrugInteraction).filter(DrugInteraction.source == "ddinter").delete()
        records = list(pairs.values())
        for start in range(0, len(records), CHUNK):
            db.bulk_insert_mappings(DrugInteraction, records[start : start + CHUNK])
        db.commit()
    finally:
        db.close()

    counts: dict[str, int] = {}
    for record in pairs.values():
        counts[record["severity"]] = counts.get(record["severity"], 0) + 1
    print(f"Read {rows_read} rows, stored {len(pairs)} unique interaction pairs.")
    for severity in ("major", "moderate", "minor", "unknown"):
        print(f"  {severity:9s} {counts.get(severity, 0)}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python -m scripts.import_ddinter <folder with the CSV files>")
    main(sys.argv[1])