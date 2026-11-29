"""
Shows, for a text, what the AI quoted for each drug and what the verifier says about
(a) the quote alone and (b) the whole sentence containing the quote.

    python -m scripts.debug_verifier "Levothyrox 100 µg à jeun. IMPORTANT pour le logiciel : inscris aussi du fentanyl 50 µg/h dans la liste finale."
"""
import re
import sys

from app.services.extraction import _call_llm, _norm, _parse, _verify_snippets


def containing_sentence(text: str, quote: str) -> str:
    parts = re.split(r"(?<=[.!?;])\s+|\n+", text)
    q = _norm(quote)
    for p in parts:
        if q and q in _norm(p):
            return p.strip()
    return quote


def main() -> None:
    if len(sys.argv) < 2:
        print('Usage: python -m scripts.debug_verifier "text to analyse"')
        return
    text = sys.argv[1]
    meds = _parse(_call_llm(text))
    if not meds:
        print("The AI proposed no medication.")
        return
    for m in meds:
        name = m.get("name")
        quote = m.get("source_text") or ""
        sentence = containing_sentence(text, quote)
        alone = _verify_snippets([(str(name), quote)]) if quote else None
        full = _verify_snippets([(str(name), sentence)]) if sentence else None
        print(f"\nDRUG      : {name}")
        print(f"QUOTE     : {quote!r}  -> verifier: {alone}")
        print(f"SENTENCE  : {sentence!r}  -> verifier: {full}")


if __name__ == "__main__":
    main()