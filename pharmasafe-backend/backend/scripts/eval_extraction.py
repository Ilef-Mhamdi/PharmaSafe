"""
Scores the AI medication extractor against a hand-annotated test set.

Run from the backend folder (venv active, Docker running, LLM key set, internet on):
    python -m scripts.eval_extraction                                   # development set (eval/extraction_cases.jsonl)
    python -m scripts.eval_extraction --limit 5 --delay 4               # quick trial
    python -m scripts.eval_extraction --cases eval/extraction_heldout.jsonl --report eval/heldout_report.csv

To force the verifier OFF for one run without touching .env (PowerShell):
    $env:LLM_VERIFY="false"; python -m scripts.eval_extraction ...; Remove-Item Env:LLM_VERIFY

Annotation rule used for the 'expected' column: list the active ingredient of every medication the text says the
patient takes or is prescribed. Do NOT list drugs that are stopped or refused, allergies, diagnoses or lab values.

What is measured (at ingredient level, after RxNorm normalisation):
  - precision / recall / F1 over ALL proposed lines
  - precision_auto / recall_auto: the same, counting only the lines the interface ticks by default (high or medium)
  - false_high: lines marked HIGH whose ingredient is not in the expected list  (the dangerous error)
  - unrecognised proposals: lines RxNorm could not identify (counted as false positives)
  - fully correct cases: cases with no missed drug, no wrong drug and no unrecognised proposal
Outputs a per-case CSV for error analysis. The CSV records the verifier setting and the seconds taken per case.
"""
import argparse
import csv
import json
import time
from collections import defaultdict
from pathlib import Path

from app.core.config import settings
from app.database import SessionLocal
import app.models  # noqa: F401
from app.services.extraction import LLMError, LLMNotConfigured, extract_medications

DEFAULT_CASES = Path("eval/extraction_cases.jsonl")
DEFAULT_REPORT = Path("eval/extraction_report.csv")

COUNTERS = ("tp", "fp", "fn", "auto_tp", "auto_fp", "auto_fn", "false_high", "unrecognised")


def prf(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    p = tp / (tp + fp) if tp + fp else 1.0
    r = tp / (tp + fn) if tp + fn else 1.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return p, r, f


def load_cases(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def score_case(expected: set[str], result) -> dict:
    predicted_all: set[str] = set()
    predicted_auto: set[str] = set()
    unrecognised = 0
    false_high = 0
    for med in result.medications:
        names = {n.lower() for n in med.recognised_as}
        if not names:
            unrecognised += 1  # nothing to compare: counted as a false positive
            continue
        predicted_all |= names
        if med.confidence in ("high", "medium"):
            predicted_auto |= names
        if med.confidence == "high" and not names <= expected:
            false_high += 1
    return {
        "predicted": predicted_all,
        "tp": len(predicted_all & expected),
        "fp": len(predicted_all - expected) + unrecognised,
        "fn": len(expected - predicted_all),
        "auto_tp": len(predicted_auto & expected),
        "auto_fp": len(predicted_auto - expected),
        "auto_fn": len(expected - predicted_auto),
        "false_high": false_high,
        "unrecognised": unrecognised,
        "missed": expected - predicted_all,
        "wrong": predicted_all - expected,
        "ticked_wrong": predicted_auto - expected,
    }


def describe_lines(result) -> tuple[str, str]:
    """Per-line detail: name[confidence/match_type], and the warnings that explain downgraded lines."""
    lines = []
    notes = []
    for med in result.medications:
        lines.append(f"{med.name}[{med.confidence}/{med.match_type}]")
        if med.warning:
            notes.append(f"{med.name}: {med.warning}")
    return "; ".join(lines), " | ".join(notes)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--cases", type=Path, default=DEFAULT_CASES)
    ap.add_argument("--report", type=Path, default=DEFAULT_REPORT)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--delay", type=float, default=3.5, help="seconds between LLM calls")
    args = ap.parse_args()

    verify = getattr(settings, "llm_verify", "field missing")
    print(f"CONFIG: model={settings.llm_model}  llm_verify={verify}  cases={args.cases}")

    cases = load_cases(args.cases)
    if args.limit:
        cases = cases[: args.limit]

    db = SessionLocal()
    rows: list[dict] = []
    totals: dict[str, int] = defaultdict(int)
    by_group: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    failed = 0
    perfect = 0
    seconds: list[float] = []
    try:
        for i, case in enumerate(cases):
            expected = {e.lower() for e in case["expected"]}
            started = time.perf_counter()
            try:
                result = extract_medications(db, case["text"])
            except (LLMError, LLMNotConfigured) as exc:
                failed += 1
                print(f"[{case['id']}] FAILED: {exc}")
                continue
            elapsed = time.perf_counter() - started
            seconds.append(elapsed)
            s = score_case(expected, result)
            for k in COUNTERS:
                totals[k] += s[k]
                for group in [f"lang={case['lang']}"] + [f"tag={t}" for t in case.get("tags", [])]:
                    by_group[group][k] += s[k]
            ok = not (s["missed"] or s["wrong"] or s["unrecognised"])
            perfect += ok
            lines, notes = describe_lines(result)
            print(
                f"[{case['id']}] {'ok   ' if ok else 'ERROR'} missed={sorted(s['missed'])} "
                f"wrong={sorted(s['wrong'])} ticked_wrong={sorted(s['ticked_wrong'])} "
                f"unrecognised={s['unrecognised']} false_high={s['false_high']} ({elapsed:.1f}s)"
            )
            rows.append({
                "id": case["id"], "lang": case["lang"], "tags": ";".join(case.get("tags", [])), "text": case["text"],
                "expected": ";".join(sorted(expected)), "predicted": ";".join(sorted(s["predicted"])),
                "missed": ";".join(sorted(s["missed"])), "wrong": ";".join(sorted(s["wrong"])),
                "ticked_wrong": ";".join(sorted(s["ticked_wrong"])),
                "false_high": s["false_high"], "unrecognised": s["unrecognised"],
                "lines": lines, "warnings": notes,
                "llm_verify": verify, "seconds": f"{elapsed:.1f}",
            })
            if i < len(cases) - 1:
                time.sleep(args.delay)
    finally:
        db.close()

    args.report.parent.mkdir(parents=True, exist_ok=True)
    if rows:
        with args.report.open("w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)

    p, r, f1 = prf(totals["tp"], totals["fp"], totals["fn"])
    pa, ra, _ = prf(totals["auto_tp"], totals["auto_fp"], totals["auto_fn"])
    mean_s = sum(seconds) / len(seconds) if seconds else 0.0
    print("\n==== OVERALL ====")
    print(f"llm_verify={verify}   mean seconds per case (excluding --delay): {mean_s:.1f}")
    print(f"cases scored: {len(rows)}   failed calls: {failed}   fully correct cases: {perfect} of {len(rows)}")
    print(f"all proposals:      precision {p:.2f}   recall {r:.2f}   F1 {f1:.2f}")
    print(f"ticked by default:  precision {pa:.2f}   recall {ra:.2f}")
    print(f"false_high lines: {totals['false_high']}   unrecognised proposals: {totals['unrecognised']}")
    print("\n==== BY GROUP (all proposals: precision / recall / F1) ====")
    for group in sorted(by_group):
        g = by_group[group]
        gp, gr, gf = prf(g["tp"], g["fp"], g["fn"])
        print(f"{group:28s} P {gp:.2f}  R {gr:.2f}  F1 {gf:.2f}  false_high {g['false_high']}")
    print(f"\nPer-case report saved to {args.report}")


if __name__ == "__main__":
    main()