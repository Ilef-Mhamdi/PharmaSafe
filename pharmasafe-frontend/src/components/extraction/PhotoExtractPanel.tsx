import { AlertCircle, ImageUp, Loader2 } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import { extractFromImage } from "../../api/extraction";
import type { ExtractedMedication, ExtractionConfidence, ImageExtractResult } from "../../types/extraction";
const MAX_BYTES = 8 * 1024 * 1024; // same limit as the backend
const ALLOWED_TYPES = ["image/jpeg", "image/png"];

const CONFIDENCE: Record<ExtractionConfidence, { label: string; badge: string }> = {
  high: { label: "High", badge: "bg-matcha-100 text-matcha-800" },
  medium: { label: "Medium: check spelling", badge: "bg-amber-100 text-amber-900" },
  low: { label: "Low: needs review", badge: "bg-red-100 text-red-800" },
};

function errMsg(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string }).msg ?? "Invalid input").join("; ");
  return "Something went wrong. Is the backend running?";
}

interface Props {
  labelB: string;
  onAddLines?: (lines: string[]) => void;
  onAddMedications?: (meds: ExtractedMedication[]) => void;
}

export default function PhotoExtractPanel({ labelB, onAddLines, onAddMedications }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageExtractResult | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [compared, setCompared] = useState(false);

  // Show the chosen photo in the browser; free the memory when it changes.
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function resetResult() {
    setResult(null);
    setPicked(new Set());
    setCompared(false);
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // lets the same file be chosen again later
    setError(null);
    resetResult();
    if (!f) {
      setFile(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(f.type)) {
      setFile(null);
      setError("Only JPEG or PNG photos are accepted.");
      return;
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      setError("This photo is larger than 8 MB.");
      return;
    }
    setFile(f);
  }

  async function onRead() {
    if (!file) return;
    setError(null);
    resetResult();
    setLoading(true);
    try {
      const res = await extractFromImage(file);
      setResult(res);
      // Nothing is ticked by default: every line from a photo must be checked by a person first.
      setPicked(new Set());
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  function togglePicked(i: number) {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function onAdd() {
    if (!result) return;
    const chosen = result.medications.filter((_, i) => picked.has(i));
    if (chosen.length === 0) return;
    onAddLines?.(chosen.map((m) => m.line));
    onAddMedications?.(chosen);
    setFile(null);
    resetResult();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-matcha-200 bg-white p-4 shadow-soft">
      <h2 className="flex items-center gap-2 font-display text-xl text-matcha-900">
        <ImageUp size={18} /> Read a prescription photo (AI draft)
      </h2>
      <p className="text-sm text-matcha-700">
        Choose a JPEG or PNG photo. An AI model reads it and proposes medication lines. It can misread handwriting, repeat
        parts of the page, or invent drug names and doses, so every line must be checked against the photo.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="file"
          accept="image/jpeg,image/png"
          onChange={onPick}
          disabled={loading}
          className="text-sm text-matcha-800"
          aria-label="Prescription photo"
        />
        <button
          type="button"
          onClick={() => void onRead()}
          disabled={!file || loading}
          className="inline-flex items-center gap-2 rounded-xl border border-matcha-400 px-4 py-2 text-sm font-medium text-matcha-800 hover:bg-matcha-50 disabled:opacity-60"
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <ImageUp size={16} />}
          Read photo
        </button>
      </div>
      {loading && <p className="text-sm text-matcha-700">Reading the photo… this can take up to a minute.</p>}

      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle size={16} /> {error}
        </p>
      )}

      {previewUrl && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-wide text-matcha-600">Your photo</p>
            <img
              src={previewUrl}
              alt="Uploaded prescription"
              className="max-h-96 w-full rounded-xl border border-matcha-200 object-contain"
            />
          </div>
          {result && (
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wide text-matcha-600">Draft transcript (may contain errors)</p>
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-matcha-200 bg-matcha-50 p-3 text-xs text-matcha-900">
                {result.transcript}
              </pre>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-3">
          {result.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {w}
            </p>
          ))}

          {result.medications.length === 0 ? (
            <p className="text-sm text-matcha-700">No medication was found in this photo.</p>
          ) : (
            <ul className="space-y-2">
              {result.medications.map((m, i) => (
                <li key={i} className="rounded-xl border border-matcha-200 p-3 text-sm">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" className="mt-1" checked={picked.has(i)} onChange={() => togglePicked(i)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-matcha-900">{m.line}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${CONFIDENCE[m.confidence].badge}`}>
                          {CONFIDENCE[m.confidence].label}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-matcha-700">
                        {m.recognised_as.length > 0
                          ? `Recognised as: ${m.recognised_as.join(" + ")}`
                          : "Not recognised in the drug database"}
                        {!m.grounded && " · this drug was not quoted from the transcript"}
                      </span>
                      {m.warning && <span className="mt-1 block text-xs text-amber-800">{m.warning}</span>}
                      {m.source_text && (
                        <span className="mt-1 block text-xs italic text-matcha-600">From the transcript: “{m.source_text}”</span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}

          {result.medications.length > 0 && (
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-2 text-sm text-matcha-800">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={compared}
                  onChange={(e) => setCompared(e.target.checked)}
                />
                I have compared the selected lines with the photo.
              </label>
              <button
                type="button"
                onClick={onAdd}
                disabled={picked.size === 0 || !compared}
                className="rounded-xl bg-matcha-600 px-4 py-2 text-sm font-medium text-white hover:bg-matcha-700 disabled:opacity-60"
              >
                Add {picked.size} selected line(s) to “{labelB}”
              </button>
            </div>
          )}

          <ul className="list-disc space-y-1 pl-5 text-xs text-matcha-700">
            {result.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}