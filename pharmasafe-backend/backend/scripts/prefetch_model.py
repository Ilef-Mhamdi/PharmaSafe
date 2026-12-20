"""Pre-download the DINOv2 weights into the Hugging Face cache (resumable, with retries).

Usage:  python -m scripts.prefetch_model
        python -m scripts.prefetch_model --model facebook/dinov2-small
"""
import argparse
import os
import time

# Generous timeouts for a slow, unstable connection (must be set before the import).
os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "120")
os.environ.setdefault("HF_HUB_ETAG_TIMEOUT", "60")

from huggingface_hub import snapshot_download  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default="facebook/dinov2-small")
    parser.add_argument("--retries", type=int, default=15)
    args = parser.parse_args()

    for attempt in range(1, args.retries + 1):
        try:
            path = snapshot_download(args.model)
            print(f"OK: {args.model} cached at {path}")
            return
        except Exception as exc:  # network drops: partial files are kept and resumed
            wait = min(5 * attempt, 60)
            print(f"[attempt {attempt}/{args.retries}] {type(exc).__name__}: {exc}")
            print(f"  retrying in {wait}s (already-downloaded bytes are kept)")
            time.sleep(wait)
    raise SystemExit("Download incomplete: run this command again, it will resume.")


if __name__ == "__main__":
    main()