"""Drug-name recall of prescription-image transcripts vs. English annotations.

MATCH RULE (fixed before any score was computed; do not tune it afterwards):
1. Annotation drug names are extracted from each annotation sentence (see PARSER).
2. The transcript is split into word tokens. Windows of 1-3 consecutive tokens are
   joined, lowercased, stripped of non-alphanumerics, and compared with the name
   using difflib similarity (0..1). The best window gives the score.
3. EXACT  = score == 1.0.
   FUZZY  = score >= 0.80 for names of 4+ characters; names under 4 characters
            (e.g. "P+H", "P/C") count only if exact.
4. Images whose log entry has finish_reason != "stop" are excluded and listed.

PARSER HISTORY (the match rule above was NOT changed in any version):
v1: only "X should be taken..." sentences; split on ". Capital" (broke on "Tab.").
v2: abbreviation periods no longer split sentences; sentences without "should"
    take the name before the first quantity word; "A or B" gives two names.
v3: advice sentences (start with "Advice", or contain "should not"/"avoided" and
    have no form word) are skipped; names made only of generic words ("Ear") are
    skipped; "A and B" gives two names; "Tas"/"Tbl"/"Tabs"/"Caps" are form words;
    "Cap ." (space before period) is handled. Every skipped sentence is printed.

Fuzzy hits can be wrong drugs; review a subset by hand against the images.
The annotation is a paraphrase, not a verbatim label, and is not pharmacist-verified.
"""
import argparse
import csv
import difflib
import json
import os
import re

FORM_WORDS = {
    "tablet", "tablets", "tab", "tabs", "tas", "tbl", "capsule", "capsules",
    "cap", "caps", "injection", "inj", "syrup", "syr", "syp", "drop", "drops",
    "ointment", "cream", "gel", "suppository", "supp", "spray", "sachet",
    "lotion", "solution",
}
UNIT_WORDS = {"mg", "ml", "mcg", "g", "iu", "gm"}
STOP_WORDS = {"one", "half", "two", "three", "four", "once", "twice", "as",
              "apply", "take", "daily"}
GENERIC_ONLY = {"ear", "eye", "nasal", "nose", "oral", "skin"}
NUMBER_RE = re.compile(r"\.?\d+([./]\d+)?(mg|ml|mcg|g)?")
ABBR_RE = re.compile(r"\b(tab|cap|syr|syp|inj|supp)\s*\.\s*", re.I)
ADVICE_RE = re.compile(r"^advice\b|\bshould not\b|\bavoided\b", re.I)
HAS_FORM_RE = re.compile(r"\b(" + "|".join(sorted(FORM_WORDS)) + r")\b", re.I)
SPLIT_NAMES_RE = re.compile(r"\s+(?:or|and)\s+", re.I)
FUZZY_THRESHOLD = 0.80
MIN_FUZZY_LEN = 4


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def clean_tokens(head):
    keep = []
    for w in head.split():
        wl = w.lower().strip(",;:")
        if wl in FORM_WORDS or wl in UNIT_WORDS or NUMBER_RE.fullmatch(wl):
            continue
        if not norm(wl):
            continue
        keep.append(w.strip(",;:"))
    return " ".join(keep)


def annotation_drugs(text):
    """Return (names, skipped) where skipped is a list of (sentence, reason)."""
    text = ABBR_RE.sub(lambda m: m.group(1) + " ", text.strip())
    names, skipped = [], []
    for sent in re.split(r"\.\s+(?=[A-Z])", text):
        sent = sent.strip().rstrip(".").strip()
        if not sent:
            continue
        if ADVICE_RE.search(sent) and not HAS_FORM_RE.search(sent):
            skipped.append((sent, "advice sentence"))
            continue
        parts = re.split(r"\s*should\b", sent, maxsplit=1, flags=re.I)
        if len(parts) == 2:
            head = parts[0]
        else:
            toks = sent.split()
            if toks and toks[0].lower() == "apply":
                toks = toks[1:]
            cut = []
            for t in toks:
                if t.lower().strip(",;:") in STOP_WORDS:
                    break
                cut.append(t)
            head = " ".join(cut)
        head = re.sub(r"\([^)]*\)", " ", head)
        found = False
        for piece in SPLIT_NAMES_RE.split(head):
            name = clean_tokens(piece)
            if not norm(name):
                continue
            if all(w.lower() in GENERIC_ONLY for w in name.split()):
                continue
            names.append(name)
            found = True
        if not found:
            skipped.append((sent, "no drug name"))
    return names, skipped


def best_match(name, tokens):
    target = norm(name)
    best = ("", 0.0)
    for size in (1, 2, 3):
        for i in range(len(tokens) - size + 1):
            window = tokens[i:i + size]
            cand = norm("".join(window))
            if not cand:
                continue
            score = difflib.SequenceMatcher(None, target, cand).ratio()
            if score > best[1]:
                best = (" ".join(window), score)
    return best


def is_fuzzy_hit(name, score):
    if len(norm(name)) < MIN_FUZZY_LEN:
        return score == 1.0
    return score >= FUZZY_THRESHOLD


def load_excluded(log_path):
    last = {}
    if os.path.exists(log_path):
        for line in open(log_path, encoding="utf-8"):
            if line.strip():
                rec = json.loads(line)
                last[rec["id"]] = rec.get("finish_reason")
    return {i for i, f in last.items() if f != "stop"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cases", default="eval/bilingual_sample40.jsonl")
    ap.add_argument("--transcripts", default="eval/transcripts_run1")
    ap.add_argument("--out", default="eval/drug_name_recall_run1_parser3.csv")
    a = ap.parse_args()

    cases = [json.loads(l) for l in open(a.cases, encoding="utf-8") if l.strip()]
    excluded = load_excluded(os.path.join(a.transcripts, "log.jsonl"))
    rows, all_skipped = [], []
    total = exact = fuzzy = 0
    scored, missing = 0, []

    for c in cases:
        cid = c["id"]
        path = os.path.join(a.transcripts, cid + ".txt")
        if cid in excluded:
            print(f"[{cid}] EXCLUDED (finish_reason != stop)")
            continue
        if not os.path.exists(path):
            missing.append(cid)
            continue
        text = open(path, encoding="utf-8", errors="replace").read()
        tokens = re.findall(r"[A-Za-z0-9+]+", text)
        names, skipped = annotation_drugs(c.get("english", ""))
        all_skipped += [(cid, s[:90], r) for s, r in skipped]
        scored += 1
        e = f = 0
        for n in names:
            match, score = best_match(n, tokens)
            ex = score == 1.0
            fz = is_fuzzy_hit(n, score)
            e += ex
            f += fz
            rows.append([cid, n, match, round(score, 2), ex, fz])
        total += len(names)
        exact += e
        fuzzy += f
        print(f"[{cid}] drugs={len(names)} exact={e} fuzzy={f} skipped={len(skipped)}")

    with open(a.out, "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["id", "annotation_drug", "best_window", "score", "exact", "fuzzy"])
        w.writerows(rows)

    print("-" * 60)
    print("Skipped annotation sentences (not counted as drugs):")
    for cid, s, r in all_skipped:
        print(f"  [{cid}] {r}: {s}")
    print("-" * 60)
    print(f"Images scored: {scored}  excluded: {sorted(excluded)}  missing: {missing}")
    print(f"Annotation drugs: {total}  (skipped sentences: {len(all_skipped)})")
    if total:
        print(f"Exact recall: {exact}/{total} = {exact / total:.2f}")
        print(f"Fuzzy recall: {fuzzy}/{total} = {fuzzy / total:.2f}")
    print(f"Per-drug detail: {a.out}")


if __name__ == "__main__":
    main()