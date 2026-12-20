import { AlertCircle, ImageUp, Loader2, ScanSearch } from "lucide-react";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  getPillRecognitionStatus,
  searchPillPhoto,
  type PillMatch,
  type PillRecognitionStatus,
  type PillSearchView,
} from "../../api/pillRecognition";
import { ReactionsNotice } from "../../components/pharmacovigilance/ReportedReactions";
import { ReferenceImage } from "../../components/pills/ReferenceImage";
import { PageHeader } from "../../components/ui/PageHeader";

const MAX_BYTES = 8 * 1024 * 1024; // same limit as the backend
const ALLOWED_TYPES = ["image/jpeg", "image/png"];
const K_CHOICES = [3, 5, 10];

function errMsg(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string }).msg ?? "Invalid input").join("; ");
  return "Something went wrong. Is the backend running?";
}

function formatNdc(ndc11: string): string {
  // 11-digit normalised NDC shown as 5-4-2, the usual normalised form.
  return ndc11.length === 11 ? `${ndc11.slice(0, 5)}-${ndc11.slice(5, 9)}-${ndc11.slice(9)}` : ndc11;
}

function MatchCard({ match, rank }: { match: PillMatch; rank: number }) {
  const percent = Math.max(0, Math.min(100, Math.round(match.similarity * 100)));
  return (
    <li className="grid gap-4 rounded-2xl border border-matcha-200 bg-white p-4 sm:grid-cols-[14rem_1fr]">
      <ReferenceImage url={match.image_url} alt={`Reference image of ${match.name}`} />
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-extrabold text-matcha-950">
            <span className="mr-2 rounded-full bg-matcha-100 px-2 py-0.5 text-xs text-matcha-800">#{rank}</span>
            {match.name}
          </p>
          <span className="text-xs font-bold text-matcha-900" title="Cosine similarity, not a probability">
            similarity {match.similarity.toFixed(2)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-matcha-100" aria-hidden="true">
          <div className="h-2 rounded-full bg-matcha-600" style={{ width: `${percent}%` }} />
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-matcha-900/80">
          <dt className="font-bold">RxNorm</dt>
          <dd>
            {match.rxnorm_name ? (
              <>
                {match.rxnorm_name} <span className="text-matcha-900/60">(RxCUI {match.rxcui})</span>
              </>
            ) : (
              <span className="text-amber-800">No RxNorm concept found for this NDC</span>
            )}
          </dd>
          <dt className="font-bold">NDC</dt>
          <dd>
            {formatNdc(match.ndc11)}
            {match.part > 1 ? ` (part ${match.part})` : ""}
          </dd>
        </dl>
      </div>
    </li>
  );
}

export default function PillRecognitionPage() {
  const [status, setStatus] = useState<PillRecognitionStatus | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [k, setK] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PillSearchView | null>(null);

  useEffect(() => {
    getPillRecognitionStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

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

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // lets the same file be chosen again later
    setError(null);
    setResult(null);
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

  async function onSearch() {
    if (!file) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      setResult(await searchPillPhoto(file, k));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pill recognition"
        description={
          status
            ? `Possible matches from ${status.reference_count} C3PI reference images (model ${status.model}).`
            : "Possible matches from the C3PI reference images."
        }
      />

      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <section className="h-fit space-y-3 rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft">
          <h2 className="flex items-center gap-2 font-display text-lg font-black text-matcha-950">
            <ImageUp className="h-5 w-5" aria-hidden="true" /> Photo of the pill
          </h2>
          <p className="text-sm text-matcha-900/70">
            One pill, on a plain background, imprint visible. JPEG or PNG, up to 8 MB. The photo is not stored.
          </p>
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={onPick}
            disabled={loading}
            className="w-full text-sm text-matcha-800"
            aria-label="Pill photo"
          />
          {previewUrl ? (
            <img src={previewUrl} alt="Chosen pill photo" className="w-full rounded-xl border border-matcha-200" />
          ) : null}
          <div className="flex items-center gap-3">
            <label htmlFor="pill-k" className="text-xs font-bold text-matcha-900">
              Matches
            </label>
            <select
              id="pill-k"
              value={k}
              onChange={(e) => setK(Number(e.target.value))}
              disabled={loading}
              className="rounded-xl border border-matcha-300 bg-white px-2 py-1 text-sm"
            >
              {K_CHOICES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void onSearch()}
              disabled={!file || loading}
              className="ml-auto inline-flex items-center gap-2 rounded-xl bg-matcha-700 px-4 py-2 text-sm font-bold text-white hover:bg-matcha-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
              Find possible matches
            </button>
          </div>
          {loading ? (
            <p className="text-xs text-matcha-900/70">Comparing… the first search also loads the image model.</p>
          ) : null}
          {error ? (
            <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
              <AlertCircle className="h-4 w-4" aria-hidden="true" /> {error}
            </p>
          ) : null}
        </section>

        <section className="space-y-4 rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft sm:p-6">
          <h2 className="font-display text-xl font-black text-matcha-950">Possible matches</h2>
          {!result ? (
            <p className="text-sm text-matcha-900/70">
              Choose a photo and run the search. Results are possible matches to check, never an identification.
            </p>
          ) : (
            <>
              <ReactionsNotice notice={result} />
              <p className="text-xs text-matcha-900/60">Method: {result.method}</p>
              {result.localization_note ? (
                <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{result.localization_note}</p>
              ) : null}
              {result.status === "no_reference_base" ? (
                <p className="text-sm text-slate-500">
                  The reference base is empty. Run scripts/download_c3pi.py and scripts/import_pill_references.py
                  first.
                </p>
              ) : (
                <ol className="space-y-3">
                  {result.matches.map((m, i) => (
                    <MatchCard key={m.reference_id} match={m} rank={i + 1} />
                  ))}
                </ol>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
