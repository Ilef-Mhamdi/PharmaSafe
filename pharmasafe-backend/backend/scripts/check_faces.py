"""
Visual check of split_faces (cahier 6.1) on real reference images: ruler-cropped image | face 1 | face 2.
Also counts how many references give 1 or 2 views over the whole gallery.
Output: data/c3pi/debug/faces.jpg (git-ignored).

Usage (from the backend folder, venv active):
    python -m scripts.check_faces --n 12 --seed 0
"""
import argparse
import csv
import random
from collections import Counter
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path("data/c3pi")
OUT = ROOT / "debug"
CELL = 240
LABEL = 18


def cell(image: Image.Image | None) -> Image.Image:
    canvas = Image.new("RGB", (CELL, CELL), (255, 255, 255))
    if image is not None:
        image = image.convert("RGB")
        scale = CELL / max(image.size)
        small = image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))))
        canvas.paste(small, ((CELL - small.width) // 2, (CELL - small.height) // 2))
    return canvas


def main() -> None:
    parser = argparse.ArgumentParser(description="Visual check of the reference face splitter.")
    parser.add_argument("--n", type=int, default=12)
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args()

    from app.services.pill_preprocess import crop_rxnav_layout, is_rxnav_layout, split_faces

    with open(ROOT / "manifest.csv", encoding="utf-8") as f:
        refs = [r for r in csv.DictReader(f) if r["role"] == "reference" and (ROOT / r["local_path"]).exists()]

    counts = Counter()
    for r in refs:
        with Image.open(ROOT / r["local_path"]) as im:
            counts[len(split_faces(im))] += 1
    print(f"Views per reference over {len(refs)} images: {dict(sorted(counts.items()))}")

    sample = random.Random(args.seed).sample(refs, min(args.n, len(refs)))
    row_h = CELL + LABEL
    sheet = Image.new("RGB", (3 * CELL, row_h * len(sample)), (255, 255, 255))
    for i, r in enumerate(sample):
        with Image.open(ROOT / r["local_path"]) as im:
            im = im.convert("RGB")
        base = crop_rxnav_layout(im) if is_rxnav_layout(im) else im
        faces = split_faces(im)
        for j, c in enumerate([cell(base), cell(faces[0]), cell(faces[1] if len(faces) > 1 else None)]):
            sheet.paste(c, (j * CELL, i * row_h))
        ImageDraw.Draw(sheet).text((4, i * row_h + CELL + 3), f"{r['name'][:60]} | views: {len(faces)}", fill=(0, 0, 0))

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / "faces.jpg", quality=90)
    print(f"Written {OUT / 'faces.jpg'}")


if __name__ == "__main__":
    main()