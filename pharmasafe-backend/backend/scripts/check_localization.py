"""
Visual check of the pill localiser on the reference images (cahier 6.1). No model, no database.

Runs prepare_reference on every downloaded reference image, reports how many pills are not located, and
writes two contact sheets under data/c3pi/debug/ (git-ignored) to look at by eye:
  not_located.jpg : a random sample of images where the pill was NOT found (whole image used)
  located.jpg     : a random sample where it was found, with the detected box in red

Usage (from the backend folder, venv active):
    python -m scripts.check_localization --sample 24 --seed 0
"""
import argparse
import csv
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path("data/c3pi")
OUT = ROOT / "debug"
TILE_W = 320
COLS = 4


def load_references() -> list[dict]:
    with open(ROOT / "manifest.csv", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["role"] == "reference"]
    return [r for r in rows if (ROOT / r["local_path"]).exists()]


def base_image(row: dict) -> Image.Image:
    """The image the localiser works on: the RxNav layout without ruler and caption."""
    from app.services.pill_preprocess import crop_rxnav_layout, is_rxnav_layout

    with Image.open(ROOT / row["local_path"]) as im:
        im.load()
        return crop_rxnav_layout(im) if is_rxnav_layout(im) else im.copy()


def tile(row: dict, box) -> Image.Image:
    base = base_image(row).convert("RGB")
    scale = TILE_W / base.width
    img = base.resize((TILE_W, max(1, round(base.height * scale))))
    if box:
        left, top, right, bottom = [round(v * scale) for v in box]
        ImageDraw.Draw(img).rectangle((left, top, right, bottom), outline=(255, 0, 0), width=3)
    canvas = Image.new("RGB", (TILE_W, img.height + 28), (255, 255, 255))
    canvas.paste(img, (0, 0))
    ImageDraw.Draw(canvas).text((4, img.height + 6), row["name"][:48], fill=(0, 0, 0))
    return canvas


def write_sheet(tiles: list[Image.Image], path: Path) -> None:
    if not tiles:
        return
    rows = (len(tiles) + COLS - 1) // COLS
    heights = [max(t.height for t in tiles[i * COLS:(i + 1) * COLS]) for i in range(rows)]
    sheet = Image.new("RGB", (COLS * TILE_W, sum(heights)), (255, 255, 255))
    y = 0
    for i in range(rows):
        for j, t in enumerate(tiles[i * COLS:(i + 1) * COLS]):
            sheet.paste(t, (j * TILE_W, y))
        y += heights[i]
    sheet.save(path, quality=90)


def main() -> None:
    parser = argparse.ArgumentParser(description="Visual check of the pill localiser on reference images.")
    parser.add_argument("--sample", type=int, default=24, help="images per contact sheet")
    parser.add_argument("--seed", type=int, default=0)
    args = parser.parse_args()

    from app.services.pill_preprocess import prepare_reference

    references = load_references()
    located, missed = [], []
    for i, row in enumerate(references, 1):
        with Image.open(ROOT / row["local_path"]) as im:
            result = prepare_reference(im)
        (located if result.localized else missed).append((row, result.box))
        if i % 200 == 0:
            print(f"{i}/{len(references)} checked", flush=True)

    print(f"Reference images: {len(references)} | pill located: {len(located)} | not located: {len(missed)}")
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "not_located.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["c3pi_path", "ndc11", "name"])
        writer.writerows([r["c3pi_path"], r["ndc11"], r["name"]] for r, _ in missed)

    rng = random.Random(args.seed)
    k = args.sample
    write_sheet([tile(r, None) for r, _ in rng.sample(missed, min(k, len(missed)))], OUT / "not_located.jpg")
    write_sheet([tile(r, b) for r, b in rng.sample(located, min(k, len(located)))], OUT / "located.jpg")
    print(f"Sheets written to {OUT}: not_located.jpg, located.jpg (list of all misses: not_located.csv)")


if __name__ == "__main__":
    main()