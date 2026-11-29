"""Draw a seeded random sample of matched rows for manual checking against images.

Samples 15 rows from fuzzy-not-exact hits and 10 rows from misses (score < 0.80),
seed 42, then writes a CSV with empty columns for the human verdict.
Verdict values to fill in: fuzzy hits -> same / different / unreadable;
misses -> on_page (drug is written on the page but the model missed it) /
not_on_page (annotation error) / unreadable.
"""
import csv
import random

SEED = 42
src = "eval/drug_name_recall_run1_parser3.csv"
out = "eval/review_sample.csv"

rows = list(csv.DictReader(open(src, encoding="utf-8")))
fuzzy = [r for r in rows if r["fuzzy"] == "True" and r["exact"] == "False"]
miss = [r for r in rows if r["fuzzy"] == "False"]
rng = random.Random(SEED)
pick = [("fuzzy", r) for r in rng.sample(fuzzy, min(15, len(fuzzy)))]
pick += [("miss", r) for r in rng.sample(miss, min(10, len(miss)))]

with open(out, "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["kind", "id", "annotation_drug", "best_window", "score", "verdict", "note"])
    for kind, r in pick:
        w.writerow([kind, r["id"], r["annotation_drug"], r["best_window"], r["score"], "", ""])
print(f"fuzzy pool {len(fuzzy)}, miss pool {len(miss)}, wrote {len(pick)} rows to {out}")