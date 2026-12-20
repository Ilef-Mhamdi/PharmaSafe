"""
Evaluates pill image recognition (cahier 6.1 and 17) on consumer photos that are NOT in the reference base.

Queries: the "dev" or "test" photos of data/c3pi/manifest.csv (2 photos per product, drawn with a fixed seed).
Gallery: every downloaded reference image (the products of the queries + the other products as distractors).

Methods compared (same photos, same gallery):
  - colour_hist_localized: HSV colour histogram of the located pill (simple non-learned baseline)
  - dinov2_whole_image:    pretrained DINOv2 on the whole photo (ablation: no localisation)
  - dinov2_localized:      pretrained DINOv2 on the located pill (the method used by the application)

A reference is relevant to a query at two levels:
  - product: same NDC labeler+product code (first 9 digits) and same part. Package sizes of one product share
             the same tablet, so they all count.
  - rxcui:   same RxNorm concept (same drug, strength and form). Can look different between manufacturers,
             so this level is more lenient. Queries whose NDC has no RxNorm link are left out of this level.

Metrics: Top-1 and Top-5 accuracy, MRR (mean of 1 / rank of the first relevant reference) and mAP (mean average
precision over the whole ranking), with 95 % bootstrap intervals over the queries (resampled 1000 times).
Nothing is written to the database. Results: eval/pill_recognition_<split>.csv and _summary.json.

Usage (from the backend folder, venv active):
    python -m scripts.eval_pill_recognition --split dev
    python -m scripts.eval_pill_recognition --split test      # final numbers: run once the method is fixed
"""
import argparse
import csv
import json
import random
import time
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path("data/c3pi")
OUT = Path("eval")
BOOTSTRAP = 1000
SEED = 20261220
HIST_BINS = (8, 4, 4)  # hue, saturation, value


def load_manifest():
    with open(ROOT / "manifest.csv", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if (ROOT / r["local_path"]).exists()]
    links = json.loads((ROOT / "ndc_rxnav.json").read_text(encoding="utf-8")) if (ROOT / "ndc_rxnav.json").exists() else {}
    for r in rows:
        r["product"] = f'{r["ndc11"][:9]}-{r["part"]}'
        r["rxcui"] = (links.get(r["ndc11"]) or {}).get("rxcui")
    return rows


def colour_histogram(image: Image.Image) -> np.ndarray:
    hsv = cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2HSV)
    hist = cv2.calcHist([hsv], [0, 1, 2], None, list(HIST_BINS), [0, 180, 0, 256, 0, 256]).flatten()
    hist = np.sqrt(hist)  # Hellinger mapping: cosine on square roots compares distributions fairly
    return hist / (np.linalg.norm(hist) or 1.0)


def vectors(rows, method: str, is_reference: bool) -> np.ndarray:
    from app.services.pill_preprocess import crop_rxnav_layout, is_rxnav_layout, prepare_query, prepare_reference
    from app.services.pill_recognition import embed

    out, batch = [], []

    def flush():
        if batch:
            out.extend(embed(batch))
            batch.clear()

    for r in rows:
        with Image.open(ROOT / r["local_path"]) as im:
            im = im.convert("RGB")
        if method == "dinov2_whole_image":
            # References still lose their ruler and caption: only the localisation step is removed.
            prepared = crop_rxnav_layout(im) if is_reference and is_rxnav_layout(im) else im
        elif method == "dinov2_ref_whole":
            # Queries are localised as in the application; references only lose ruler and caption.
            if is_reference:
                prepared = crop_rxnav_layout(im) if is_rxnav_layout(im) else im
            else:
                prepared = prepare_query(im).image
        else:
            prepared = (prepare_reference(im) if is_reference else prepare_query(im)).image
        if method == "colour_hist_localized":
            out.append(colour_histogram(prepared))
        else:
            batch.append(prepared)
            if len(batch) == 16:
                flush()
    flush()
    matrix = np.asarray(out, dtype=np.float32)
    return matrix / np.linalg.norm(matrix, axis=1, keepdims=True).clip(min=1e-12)

def face_vectors(rows) -> tuple[np.ndarray, np.ndarray]:
    """One vector per pill face of every reference image, and the gallery index each face belongs to."""
    from app.services.pill_preprocess import split_faces
    from app.services.pill_recognition import embed

    out, owner, batch = [], [], []

    def flush():
        if batch:
            out.extend(embed(batch))
            batch.clear()

    for i, r in enumerate(rows):
        with Image.open(ROOT / r["local_path"]) as im:
            faces = split_faces(im.convert("RGB"))
        for face in faces:
            batch.append(face)
            owner.append(i)
            if len(batch) == 16:
                flush()
    flush()
    matrix = np.asarray(out, dtype=np.float32)
    return matrix / np.linalg.norm(matrix, axis=1, keepdims=True).clip(min=1e-12), np.asarray(owner)

def ranking_metrics(order: np.ndarray, relevant: np.ndarray) -> dict:
    """order: gallery indices best first; relevant: boolean per gallery index."""
    assert relevant.ndim == 1 and relevant.any(), "relevance must be a 1-D boolean vector with at least one hit"   
    hits = relevant[order]
    positions = np.flatnonzero(hits)
    first = int(positions[0]) + 1
    precision_at_hits = np.arange(1, len(positions) + 1) / (positions + 1)
    return {"rank": first, "top1": float(first <= 1), "top5": float(first <= 5), "rr": 1.0 / first,
            "ap": float(precision_at_hits.mean())}


def bootstrap(values: list[float]) -> tuple[float, float, float]:
    rng = random.Random(SEED)
    n = len(values)
    means = sorted(sum(values[rng.randrange(n)] for _ in range(n)) / n for _ in range(BOOTSTRAP))
    return sum(values) / n, means[int(0.025 * BOOTSTRAP)], means[int(0.975 * BOOTSTRAP) - 1]


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate pill image recognition.")
    parser.add_argument("--split", choices=["dev", "test"], default="dev")
    parser.add_argument("--methods", default="colour_hist_localized,dinov2_whole_image,dinov2_localized,dinov2_ref_whole")
    parser.add_argument("--tag", default="", help="suffix for the output files, to keep other runs")
    args = parser.parse_args()
    methods = args.methods.split(",")

    rows = load_manifest()
    gallery = [r for r in rows if r["role"] == "reference"]
    queries = [r for r in rows if r["role"] == "query" and r["split"] == args.split]
    in_gallery = {r["product"] for r in gallery}
    skipped = [q for q in queries if q["product"] not in in_gallery]
    queries = [q for q in queries if q["product"] in in_gallery]
    print(f"Gallery: {len(gallery)} reference images | {args.split} queries: {len(queries)} "
          f"(left out, reference not downloaded: {len(skipped)})")

    g_product = np.array([r["product"] for r in gallery], dtype=object)
    g_rxcui = np.array([r["rxcui"] for r in gallery], dtype=object)

    per_query, summary = [], {}
    for method in methods:
        started = time.time()
        if method == "dinov2_ref_faces":
            # Queries as in the application; each reference is scored by its best-matching face.
            face_matrix, owner = face_vectors(gallery)
            q = vectors(queries, "dinov2_localized", is_reference=False)
            face_scores = q @ face_matrix.T
            scores = np.full((len(queries), len(gallery)), -np.inf, dtype=np.float32)
            for j, i in enumerate(owner):
                scores[:, i] = np.maximum(scores[:, i], face_scores[:, j])
        else:
            g = vectors(gallery, method, is_reference=True)
            q = vectors(queries, method, is_reference=False)
            scores = q @ g.T
        results = {"product": [], "rxcui": []}
        for i, query in enumerate(queries):
            order = np.argsort(-scores[i], kind="stable")
            product_rel = np.array([p == query["product"] for p in g_product])
            m = ranking_metrics(order, product_rel)
            results["product"].append(m)
            row = {"method": method, "split": args.split, "query": query["local_path"], "ndc11": query["ndc11"],
                   "name": query["name"], "product_rank": m["rank"], "top_match": gallery[order[0]]["name"],
                   "top_similarity": round(float(scores[i, order[0]]), 4), "rxcui_rank": ""}
            if query["rxcui"]:
                rx = ranking_metrics(order, g_rxcui == query["rxcui"])
                results["rxcui"].append(rx)
                row["rxcui_rank"] = rx["rank"]
            per_query.append(row)

        summary[method] = {}
        for level, ms in results.items():
            if not ms:
                continue
            summary[method][level] = {"queries": len(ms)}
            for key, label in (("top1", "top1_accuracy"), ("top5", "top5_accuracy"), ("rr", "mrr"), ("ap", "map")):
                mean, low, high = bootstrap([m[key] for m in ms])
                summary[method][level][label] = {"value": round(mean, 4), "ci95": [round(low, 4), round(high, 4)]}
        p = summary[method]["product"]
        print(f"{method:24s} product level: top1 {p['top1_accuracy']['value']:.3f} "
              f"top5 {p['top5_accuracy']['value']:.3f} mrr {p['mrr']['value']:.3f} map {p['map']['value']:.3f} "
              f"({time.time() - started:.0f} s)", flush=True)

    OUT.mkdir(exist_ok=True)
    with open(OUT / f"pill_recognition_{args.split}{args.tag}.csv", "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(per_query[0].keys()))
        writer.writeheader()
        writer.writerows(per_query)
    report = {
        "measured_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "split": args.split,
        "gallery_images": len(gallery),
        "gallery_products": len(in_gallery),
        "queries": len(queries),
        "chance_top1_approx": round(1 / len(in_gallery), 4),
        "bootstrap_resamples": BOOTSTRAP,
        "methods": summary,
    }
    (OUT / f"pill_recognition_{args.split}{args.tag}_summary.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"Written: eval/pill_recognition_{args.split}{args.tag}.csv and eval/pill_recognition_{args.split}{args.tag}_summary.json")
    

if __name__ == "__main__":
    main()
