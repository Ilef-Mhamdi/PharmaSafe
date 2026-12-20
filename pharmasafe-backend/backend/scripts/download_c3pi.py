"""
Downloads a reproducible subset of the C3PI pill image archive (NLM, cahier sections 6.1 and 10).

The archive (https://data.lhncbc.nlm.nih.gov/public/Pills/) is a US Government work of the National Library
of Medicine. The full consumer set is 2.6 TB, so only a subset is taken:

  - reference images: the RxNav layout images (type MC_API_RXNAV_V1.3), one studio photo per product part,
    with a millimetre ruler and a caption bar. Saved resized to data/c3pi/reference/.
  - query images: consumer-grade photos (type C3PI_Test, JPG) of products that ARE in the reference set.
    Never used as references. Split into "dev" (to check the preprocessing) and "test" (final numbers only).
    Saved resized to data/c3pi/queries/.

Products are drawn with a fixed seed from the products that have both kinds of image, so the subset is the
same on every machine. Files already downloaded are skipped, so the script can be stopped and run again.
A manifest (data/c3pi/manifest.csv) lists every image: role, split, NDC, part, name and original path.

Usage (from the backend folder, venv active):
    python -m scripts.download_c3pi                         # dry run: prints the plan, downloads only the index
    python -m scripts.download_c3pi --download              # downloads the images (about 1.5 GB, resumable)
    python -m scripts.download_c3pi --download --references 1000 --test 200 --dev 40 --photos 2
"""
import argparse
import csv
import io
import random
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import httpx
from PIL import Image, ImageOps

BASE_URL = "https://data.lhncbc.nlm.nih.gov/public/Pills/"
INDEX_NAME = "directory_of_images.txt"
ROOT = Path("data/c3pi")
REFERENCE_TYPE = "MC_API_RXNAV_V1.3"
CONSUMER_TYPE = "C3PI_Test"
SEED = 20261220
REFERENCE_MAX_SIDE = 1024  # the RxNav layout is 1024 x 896: kept as is
QUERY_MAX_SIDE = 1600  # consumer photos are about 4000 x 3000: reduced, the pill stays readable
JPEG_QUALITY = 92
HEADERS = {"User-Agent": "Mozilla/5.0 (PharmaSafe research download)"}  # the server refuses some default agents
RETRIES = 6


def get_with_retries(client: httpx.Client, url: str) -> bytes:
    for attempt in range(1, RETRIES + 1):
        try:
            response = client.get(url)
            response.raise_for_status()
            return response.content
        except httpx.HTTPError:
            if attempt == RETRIES:
                raise
            time.sleep(min(60, 5 * attempt))  # the connection drops now and then: wait and try again
    raise AssertionError("unreachable")


def load_index(client: httpx.Client) -> list[dict]:
    """The archive's own directory of images (cached). Fields: NDC11 | part | path | image type | name."""
    path = ROOT / INDEX_NAME
    if not path.exists():
        ROOT.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get_with_retries(client, BASE_URL + INDEX_NAME))
    rows = []
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        fields = line.split("|")
        if len(fields) != 5:
            continue
        ndc, part, image_path, image_type, name = (f.strip() for f in fields)
        rows.append({"ndc11": ndc, "part": int(part) if part.isdigit() else 1, "c3pi_path": image_path,
                     "image_type": image_type, "name": name})
    return rows


def plan(rows: list[dict], n_references: int, n_test: int, n_dev: int, photos: int) -> list[dict]:
    """
    Chooses the products and images. A product is an (NDC11, part) pair.
    Only products with a reference image AND at least `photos` consumer JPG photos are eligible.
    dev and test products are disjoint and are all inside the reference set; the other reference products
    are distractors (a query can be confused with them, as in real use).
    """
    references: dict[tuple, list[dict]] = defaultdict(list)
    consumer: dict[tuple, list[dict]] = defaultdict(list)
    for row in rows:
        key = (row["ndc11"], row["part"])
        if row["image_type"] == REFERENCE_TYPE:
            references[key].append(row)
        elif row["image_type"] == CONSUMER_TYPE and row["c3pi_path"].upper().endswith(".JPG"):
            consumer[key].append(row)

    eligible = sorted(k for k in references if len(consumer.get(k, [])) >= photos)
    rng = random.Random(SEED)
    rng.shuffle(eligible)
    chosen = eligible[:n_references]
    if n_dev + n_test > len(chosen):
        raise SystemExit(f"dev + test ({n_dev + n_test}) is larger than the reference set ({len(chosen)})")

    manifest = []
    for i, key in enumerate(chosen):
        reference = sorted(references[key], key=lambda r: r["c3pi_path"])[0]
        manifest.append({**reference, "role": "reference", "split": "",
                         "local_path": f"reference/{key[0]}_{key[1]}.jpg"})
        split = "dev" if i < n_dev else "test" if i < n_dev + n_test else None
        if split:
            for j, photo in enumerate(rng.sample(sorted(consumer[key], key=lambda r: r["c3pi_path"]), photos)):
                manifest.append({**photo, "role": "query", "split": split,
                                 "local_path": f"queries/{key[0]}_{key[1]}_{j}.jpg"})
    return manifest


def save_resized(data: bytes, target: Path, max_side: int) -> None:
    with Image.open(io.BytesIO(data)) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")
        im.thumbnail((max_side, max_side))
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_suffix(".part")
        im.save(tmp, "JPEG", quality=JPEG_QUALITY)
        tmp.replace(target)  # never leave a half-written image behind


def download_one(client: httpx.Client, row: dict) -> str:
    target = ROOT / row["local_path"]
    if target.exists():
        return "skipped"
    data = get_with_retries(client, BASE_URL + row["c3pi_path"])
    save_resized(data, target, REFERENCE_MAX_SIDE if row["role"] == "reference" else QUERY_MAX_SIDE)
    return "downloaded"


def write_manifest(manifest: list[dict]) -> None:
    fields = ["role", "split", "ndc11", "part", "name", "image_type", "c3pi_path", "local_path"]
    with open(ROOT / "manifest.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(manifest)


def main() -> None:
    parser = argparse.ArgumentParser(description="Download a reproducible subset of the C3PI pill images.")
    parser.add_argument("--download", action="store_true", help="download the images (default: dry run)")
    parser.add_argument("--references", type=int, default=1000, help="number of reference products")
    parser.add_argument("--test", type=int, default=200, help="products with query photos, final evaluation")
    parser.add_argument("--dev", type=int, default=40, help="products with query photos, preprocessing checks")
    parser.add_argument("--photos", type=int, default=2, help="consumer photos per dev/test product")
    parser.add_argument("--workers", type=int, default=12, help="parallel downloads")
    args = parser.parse_args()

    with httpx.Client(headers=HEADERS, timeout=180, follow_redirects=True) as client:
        rows = load_index(client)
        manifest = plan(rows, args.references, args.test, args.dev, args.photos)
        write_manifest(manifest)
        counts = defaultdict(int)
        for row in manifest:
            counts[(row["role"], row["split"])] += 1
        print(f"Index rows: {len(rows)} | plan: " + ", ".join(f"{r} {s or ''}: {n}".replace("  ", " ")
                                                              for (r, s), n in sorted(counts.items())))
        missing = [r for r in manifest if not (ROOT / r["local_path"]).exists()]
        print(f"Already on disk: {len(manifest) - len(missing)} | to download: {len(missing)}")
        if not args.download:
            print("DRY RUN: only the index and the manifest were written. Add --download to fetch the images.")
            return

        done = failed = 0
        with ThreadPoolExecutor(args.workers) as pool:
            futures = {pool.submit(download_one, client, row): row for row in missing}
            for future in as_completed(futures):
                try:
                    future.result()
                    done += 1
                except Exception as exc:  # one broken file must not stop the others; it is reported
                    failed += 1
                    print(f"FAILED {futures[future]['c3pi_path']}: {type(exc).__name__}: {exc}")
                if (done + failed) % 50 == 0:
                    print(f"{done + failed}/{len(missing)} (failed {failed})", flush=True)
        print(f"Finished: downloaded {done}, failed {failed}. Run again to retry the failed ones.")


if __name__ == "__main__":
    main()
