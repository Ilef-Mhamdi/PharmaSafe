"""
Retrieval diagnostic sheet (cahier 6.1): for random evaluation queries, shows what the model sees.

Columns: query photo with the detected box | query crop given to the model | crop of the CORRECT reference
| crop of the top-1 retrieved reference. Reads eval/pill_recognition_<split>.csv written by the evaluation.
Output: data/c3pi/debug/retrieval_<split>.jpg (git-ignored).

Usage (from the backend folder, venv active):
    python -m scripts.check_retrieval --n 10 --seed 0
"""
import argparse
import csv
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path("data/c3pi")
OUT = ROOT / "debug"
CELL = 240
LABEL = 18


def load_manifest() -> list[dict]:
    with open(ROOT / "manifest.csv", encoding="utf-8") as f:
        return [r for r in csv.DictReader(f) if (ROOT / r["local_path"]).exists()]


def cell(image: Image.Image, box=None) -> Image.Image:
    image = image.convert("RGB")
    scale = CELL / max(image.size)
    small = image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))))
    if box:
        ImageDraw.Draw(small).rectangle([round(v * scale) for v in box], outline=(255, 0, 0), width=3)
    canvas = Image.new("RGB", (CELL, CELL), (255, 255, 255))
    canvas.paste(small, ((CELL - small.width) // 2, (CELL - small.height) // 2))
    return canvas


def load(row: dict) -> Image.Image:
    with Image.open(ROOT / row["local_path"]) as im:
        return im.convert("RGB")


def main() -> None:
    parser = argparse.ArgumentParser(description="Retrieval diagnostic sheet.")
    parser.add_argument("--split", default="dev")
    parser.add_argument("--method", default="dinov2_localized")
    parser.add_argument("--n", type=int, default=8)
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args()

    from app.services.pill_preprocess import prepare_query, prepare_reference

    manifest = load_manifest()
    refs = [m for m in manifest if m["role"] == "reference"]
    queries = {m["local_path"]: m for m in manifest if m["role"] == "query"}
    by_product, by_name = {}, {}
    for m in refs:
        by_product.setdefault((m["ndc11"][:9], m["part"]), m)
        by_name.setdefault(m["name"], m)

    with open(Path("eval") / f"pill_recognition_{args.split}.csv", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["method"] == args.method]
    sample = random.Random(args.seed).sample(rows, min(args.n, len(rows)))

    row_h = CELL + LABEL
    sheet = Image.new("RGB", (4 * CELL, row_h * len(sample)), (255, 255, 255))
    for i, r in enumerate(sample):
        q = queries[r["query"]]
        truth = by_product[(q["ndc11"][:9], q["part"])]
        top = by_name.get(r["top_match"])
        qres = prepare_query(load(q))
        cells = [cell(load(q), qres.box), cell(qres.image),
                 cell(prepare_reference(load(truth)).image),
                 cell(prepare_reference(load(top)).image) if top else Image.new("RGB", (CELL, CELL), (200, 200, 200))]
        y = i * row_h
        for j, c in enumerate(cells):
            sheet.paste(c, (j * CELL, y))
        text = f"query: {r['name']} | rank of correct product: {r['product_rank']} | top-1: {r['top_match']} ({r['top_similarity']})"
        ImageDraw.Draw(sheet).text((4, y + CELL + 3), text[:150], fill=(0, 0, 0))

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"retrieval_{args.split}.jpg"
    sheet.save(path, quality=90)
    print(f"Written {path} ({len(sample)} queries; columns: query+box | query crop | correct reference | top-1 retrieved)")


if __name__ == "__main__":
    main()