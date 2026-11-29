import csv, json, os, random

d = "eval/prescriptions/bilingual"
EXCLUDE = {"0174", "0185", "0186", "0674", "0676", "0747"}  # typo, conflicting duplicates, missing rows

disk = {}
for root, _, files in os.walk(d):
    for f in files:
        stem, ext = os.path.splitext(f)
        if ext.lower() in (".jpg", ".jpeg", ".png"):
            disk[stem.strip()] = os.path.join(root, f).replace("\\", "/")

seen, items = set(), []
for r in csv.DictReader(open(f"{d}/Prescriptions_Dataset.csv", encoding="utf-8-sig")):
    name = (r.get("image_filename") or "").strip()
    if not name:
        continue
    stem = os.path.splitext(name)[0]
    if stem in EXCLUDE or stem in seen or stem not in disk:
        continue
    seen.add(stem)
    items.append({"id": stem, "image": disk[stem], "english": (r.get("description_english") or "").strip()})

items.sort(key=lambda x: x["id"])
with open("eval/bilingual_manifest.jsonl", "w", encoding="utf-8") as f:
    for it in items:
        f.write(json.dumps(it, ensure_ascii=False) + "\n")

sample = random.Random(42).sample(items, 40)
with open("eval/bilingual_sample40.jsonl", "w", encoding="utf-8") as f:
    for it in sorted(sample, key=lambda x: x["id"]):
        f.write(json.dumps(it, ensure_ascii=False) + "\n")

print("usable pairs:", len(items), "| sample written:", len(sample))