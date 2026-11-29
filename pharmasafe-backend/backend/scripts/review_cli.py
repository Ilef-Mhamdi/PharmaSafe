"""One-key review of the 25 sampled rows. Opens each image, asks for a verdict.

Fuzzy rows: s = same, d = different, u = unreadable
Miss rows:  p = on_page, n = not_on_page, u = unreadable
Press q to quit; progress is saved after every answer. Run again to continue.
Rows whose image cannot be found are marked no_image and are NOT answered.
"""
import csv
import glob
import os

SRC = "eval/review_sample.csv"
OUT = "eval/review_verdicts.csv"
ROOT = "eval/prescriptions/bilingual"
ALLOWED = {"fuzzy": {"s": "same", "d": "different", "u": "unreadable"},
           "miss": {"p": "on_page", "n": "not_on_page", "u": "unreadable"}}
VALID = {v for d in ALLOWED.values() for v in d.values()}
FIELDS = ["n", "kind", "id", "annotation_drug", "best_window", "verdict"]
EXT = (".jpg", ".jpeg", ".png", ".bmp", ".webp")

src_rows = list(csv.DictReader(open(SRC, encoding="utf-8-sig")))
done = {}
if os.path.exists(OUT):
    for r in csv.DictReader(open(OUT, encoding="utf-8-sig")):
        done[r["n"]] = r["verdict"]


def find_image(i):
    hits = glob.glob(os.path.join(ROOT, "**", i + ".*"), recursive=True)
    hits = [h for h in hits if h.lower().endswith(EXT)]
    return os.path.abspath(hits[0]) if hits else None


def save():
    with open(OUT, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        for n, r in enumerate(src_rows, 1):
            w.writerow({"n": n, "kind": r["kind"], "id": r["id"],
                        "annotation_drug": r["annotation_drug"],
                        "best_window": r["best_window"],
                        "verdict": done.get(str(n), "")})


for n, r in enumerate(src_rows, 1):
    if done.get(str(n)) in VALID:
        continue
    path = find_image(r["id"])
    print(f"\n[{n}/{len(src_rows)}] image {r['id']}")
    if not path:
        print("  IMAGE NOT FOUND - marked no_image, skipping")
        done[str(n)] = "no_image"
        save()
        continue
    try:
        os.startfile(path)
    except OSError as e:
        print(f"  (could not open automatically: {e})\n  open it yourself: {path}")
    keys = ALLOWED[r["kind"]]
    print(f"  annotation: {r['annotation_drug']}")
    print(f"  model wrote: {r['best_window']}")
    while True:
        k = input("  " + ", ".join(f"{a}={b}" for a, b in keys.items()) + ", q=quit > ").strip().lower()
        if k == "q":
            save()
            raise SystemExit("saved, run again to continue")
        if k in keys:
            done[str(n)] = keys[k]
            save()
            break
        print("  not a valid key for this row, try again")
save()
print("\nDone. Saved to", OUT)