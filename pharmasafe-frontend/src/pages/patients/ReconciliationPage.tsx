import { AlertCircle, ArrowLeft, ArrowRightLeft, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { extractMedications } from "../../api/extraction";
import { compareLists, getCurrentList } from "../../api/reconciliation";
import { apiClient } from "../../api/client";
import PhotoExtractPanel from "../../components/extraction/PhotoExtractPanel";
import { useCanWrite } from "../../hooks/useCanWrite";
import type { InteractionSeverity, Patient } from "../../types";
import type { ExtractionConfidence, ExtractResult } from "../../types/extraction";
import type { ReconcileItem, ReconcileResult, ReconcileStatus } from "../../types/reconciliation";

function errMsg(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string }).msg ?? "Invalid input").join("; ");
  return "Something went wrong. Is the backend running?";
}

const toLines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

const STATUS: Record<ReconcileStatus, { label: string; badge: string; card: string }> = {
  omitted: { label: "Omitted", badge: "bg-red-100 text-red-800", card: "border-red-200" },
  dose_changed: { label: "Dose changed", badge: "bg-amber-100 text-amber-900", card: "border-amber-200" },
  added: { label: "Added", badge: "bg-sky-100 text-sky-900", card: "border-sky-200" },
  continued: { label: "Continued", badge: "bg-matcha-100 text-matcha-800", card: "border-matcha-200" },
};

const SEVERITY: Record<InteractionSeverity, { label: string; badge: string }> = {
  major: { label: "Major", badge: "bg-red-100 text-red-800" },
  moderate: { label: "Moderate", badge: "bg-amber-100 text-amber-900" },
  minor: { label: "Minor", badge: "bg-matcha-100 text-matcha-800" },
  unknown: { label: "Unclassified", badge: "bg-gray-100 text-gray-700" },
};

const CONFIDENCE: Record<ExtractionConfidence, { label: string; badge: string }> = {
  high: { label: "High", badge: "bg-matcha-100 text-matcha-800" },
  medium: { label: "Medium: check spelling", badge: "bg-amber-100 text-amber-900" },
  low: { label: "Low: needs review", badge: "bg-red-100 text-red-800" },
};

function ItemCard({ item, labelA, labelB }: { item: ReconcileItem; labelA: string; labelB: string }) {
  const s = STATUS[item.status];
  return (
    <li className={`rounded-2xl border bg-white p-4 shadow-soft ${s.card}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.badge}`}>{s.label}</span>
        <span className="font-medium capitalize text-matcha-900">{item.drug.name}</span>
        {item.needs_review && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900">Needs review (approximate match)</span>
        )}
      </div>
      <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
        <p className="text-matcha-800">
          <span className="text-xs uppercase tracking-wide text-matcha-600">{labelA}</span>
          <br />
          {item.text_a ?? <span className="text-matcha-500">—</span>}
        </p>
        <p className="text-matcha-800">
          <span className="text-xs uppercase tracking-wide text-matcha-600">{labelB}</span>
          <br />
          {item.text_b ?? <span className="text-matcha-500">—</span>}
        </p>
      </div>
      {item.note && <p className="mt-2 text-xs text-matcha-700">{item.note}</p>}
    </li>
  );
}

export default function ReconciliationPage() {
  const { id } = useParams();
  const patientId = Number(id);
  const canWrite = useCanWrite();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [textA, setTextA] = useState("");
  const [textB, setTextB] = useState("");
  const [labelA, setLabelA] = useState("Current medications");
  const [labelB, setLabelB] = useState("New list");
  const [loadingList, setLoadingList] = useState(true);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReconcileResult | null>(null);

  // --- AI extraction (fills the second list) ---
  const [rawText, setRawText] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<ExtractResult | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [p, cur] = await Promise.all([
          apiClient.get<Patient>(`/patients/${patientId}`),
          getCurrentList(patientId),
        ]);
        if (cancelled) return;
        setPatient(p.data);
        setTextA(cur.lines.map((l) => l.text).join("\n"));
      } catch (e) {
        if (!cancelled) setError(errMsg(e));
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  async function onCompare() {
    setError(null);
    const listA = toLines(textA);
    const listB = toLines(textB);
    if (listA.length === 0 && listB.length === 0) {
      setError("Enter at least one medication line.");
      return;
    }
    setComparing(true);
    try {
      setResult(await compareLists({ listA, listB, labelA, labelB, patientId }));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setComparing(false);
    }
  }

  async function onExtract() {
    setExtractError(null);
    setExtraction(null);
    if (rawText.trim().length < 3) {
      setExtractError("Paste some prescription text first.");
      return;
    }
    setExtracting(true);
    try {
      const res = await extractMedications(rawText);
      setExtraction(res);
      // lines the checks could not confirm start unticked, so nothing doubtful slips in by accident
      setPicked(new Set(res.medications.map((m, i) => (m.confidence === "low" ? -1 : i)).filter((i) => i >= 0)));
    } catch (e) {
      setExtractError(errMsg(e));
    } finally {
      setExtracting(false);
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

  // Shared by the text extraction box and the photo panel.
  function addLinesToListB(lines: string[]) {
    if (lines.length === 0) return;
    setTextB((prev) => [prev.trim(), ...lines].filter(Boolean).join("\n"));
  }

  function addPickedToListB() {
    if (!extraction) return;
    const lines = extraction.medications.filter((_, i) => picked.has(i)).map((m) => m.line);
    if (lines.length === 0) return;
    addLinesToListB(lines);
    setExtraction(null);
    setRawText("");
  }

  const box =
    "w-full rounded-xl border border-matcha-200 bg-white px-3 py-2 text-sm text-matcha-900 outline-none focus:border-matcha-500 focus:ring-2 focus:ring-matcha-200";

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <Link to={`/patients/${patientId}`} className="inline-flex items-center gap-1 text-sm text-matcha-700 hover:underline">
        <ArrowLeft size={14} /> Back to patient
      </Link>
      <div>
        <h1 className="font-display text-3xl text-matcha-900">Medication reconciliation</h1>
        <p className="text-sm text-matcha-700">
          {patient ? `${patient.first_name} ${patient.last_name} · #${patient.id}` : "Loading patient…"}
        </p>
        <p className="mt-1 text-sm text-matcha-700">
          Write one medication per line, for example “Warfarin 5 mg once daily”. Brand names are accepted.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-matcha-200 bg-white p-4 shadow-soft">
          <input className={box} value={labelA} onChange={(e) => setLabelA(e.target.value)} aria-label="Name of first list" />
          <textarea
            className={`${box} h-56 font-mono`}
            value={textA}
            onChange={(e) => setTextA(e.target.value)}
            placeholder={loadingList ? "Loading current medications…" : "One medication per line"}
          />
          <p className="text-xs text-matcha-600">Pre-filled from the patient’s record. You can edit it.</p>
        </div>
        <div className="space-y-2 rounded-2xl border border-matcha-200 bg-white p-4 shadow-soft">
          <input className={box} value={labelB} onChange={(e) => setLabelB(e.target.value)} aria-label="Name of second list" />
          <textarea
            className={`${box} h-56 font-mono`}
            value={textB}
            onChange={(e) => setTextB(e.target.value)}
            placeholder={"Discharge list or new prescription\nOne medication per line"}
          />
        </div>
      </div>
      {canWrite && (
      <div className="space-y-3 rounded-2xl border border-matcha-200 bg-white p-4 shadow-soft">
        <h2 className="flex items-center gap-2 font-display text-xl text-matcha-900">
          <Sparkles size={18} /> Extract from prescription text (AI)
        </h2>
        <p className="text-sm text-matcha-700">
          Paste a prescription or discharge note. The AI proposes medication lines; you review them, then add them to the
          second list.
        </p>
        <textarea
          className={`${box} h-28`}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="e.g. Rx: Coumadin 5 mg 1 comp le soir pendant 30 jours; Doliprane 1 g si douleur, max 3/jour"
        />
        <button
          type="button"
          onClick={() => void onExtract()}
          disabled={extracting}
          className="inline-flex items-center gap-2 rounded-xl border border-matcha-400 px-4 py-2 text-sm font-medium text-matcha-800 hover:bg-matcha-50 disabled:opacity-60"
        >
          {extracting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
          Extract medications
        </button>
        {extractError && (
          <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle size={16} /> {extractError}
          </p>
        )}
        {extraction && (
          <div className="space-y-3">
            {extraction.warnings.map((w) => (
              <p key={w} className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
                <AlertCircle size={16} className="mt-0.5 shrink-0" /> {w}
              </p>
            ))}
            {extraction.medications.length === 0 ? (
              <p className="text-sm text-matcha-700">No medication found in this text.</p>
            ) : (
              <ul className="space-y-2">
                {extraction.medications.map((m, i) => (
                  <li key={i} className="rounded-xl border border-matcha-200 p-3 text-sm">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={picked.has(i)}
                        onChange={() => togglePicked(i)}
                      />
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
                          {!m.grounded && " · the AI did not quote this drug from your text"}
                        </span>
                        {m.warning && <span className="mt-1 block text-xs font-medium text-red-700">{m.warning}</span>}
                        {m.source_text && (
                          <span className="mt-1 block text-xs italic text-matcha-600">From the text: “{m.source_text}”</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {extraction.medications.length > 0 && (
              <button
                type="button"
                onClick={addPickedToListB}
                disabled={picked.size === 0}
                className="rounded-xl bg-matcha-600 px-4 py-2 text-sm font-medium text-white hover:bg-matcha-700 disabled:opacity-60"
              >
                Add {picked.size} selected line(s) to “{labelB}”
              </button>
            )}
            <ul className="list-disc space-y-1 pl-5 text-xs text-matcha-700">
              {extraction.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

    )}    

      {canWrite ? (
        <PhotoExtractPanel labelB={labelB} onAddLines={addLinesToListB} />
      ) : (
        <p className="rounded-xl bg-matcha-50 p-3 text-sm text-matcha-800">
          Your account is read-only, so AI extraction is not available.
        </p>
      )}
      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle size={16} /> {error}
        </p>
      )}

      <button
        onClick={() => void onCompare()}
        disabled={comparing || loadingList}
        className="inline-flex items-center gap-2 rounded-xl bg-matcha-600 px-5 py-2.5 text-sm font-medium text-white shadow-soft hover:bg-matcha-700 disabled:opacity-60"
      >
        {comparing ? <Loader2 size={16} className="animate-spin" /> : <ArrowRightLeft size={16} />}
        Compare lists
      </button>

      {result && (
        <section className="space-y-5">
          <div className="flex flex-wrap gap-2 text-sm">
            {(["omitted", "dose_changed", "added", "continued"] as ReconcileStatus[]).map((k) => (
              <span key={k} className={`rounded-full px-3 py-1 font-medium ${STATUS[k].badge}`}>
                {STATUS[k].label}: {result.summary[k] ?? 0}
              </span>
            ))}
            <span className="rounded-full bg-gray-100 px-3 py-1 font-medium text-gray-700">
              Not compared: {result.summary.unresolved ?? 0}
            </span>
          </div>

          {(result.duplicates ?? []).length > 0 && (
            <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="flex items-center gap-2 font-display text-xl text-amber-900">
                <AlertCircle size={18} /> Possible duplicate therapy
              </h2>
              <ul className="space-y-3 text-sm text-amber-900">
                {(result.duplicates ?? []).map((d, i) => (
                  <li key={`${d.list}-${d.drug.rxcui}-${i}`}>
                    <p className="font-medium capitalize">
                      {d.drug.name}{" "}
                      <span className="text-xs font-normal normal-case text-amber-800">
                        ({d.list === "A" ? result.label_a : result.label_b})
                      </span>
                    </p>
                    <ul className="list-disc pl-5">
                      {d.lines.map((l, j) => (
                        <li key={j}>{l}</li>
                      ))}
                    </ul>
                    {d.note && <p className="mt-1 text-xs">{d.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}


          {result.items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-matcha-300 p-6 text-center text-matcha-700">
              No identifiable medications to compare.
            </p>
          ) : (
            <ul className="space-y-3">
              {result.items.map((it) => (
                <ItemCard key={it.drug.rxcui} item={it} labelA={result.label_a} labelB={result.label_b} />
              ))}
            </ul>
          )}

          {result.unresolved.length > 0 && (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
              <h2 className="mb-2 text-sm font-medium text-gray-800">Not compared (drug not identified)</h2>
              <ul className="space-y-1 text-sm text-gray-700">
                {result.unresolved.map((u, i) => (
                  <li key={i}>
                    “{u.text}” <span className="text-xs text-gray-500">
                      ({u.list === "A" ? result.label_a : result.label_b}
                      {u.reason === "unavailable" ? ", drug service unavailable" : ""})
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <h2 className="flex items-center gap-2 font-display text-xl text-matcha-900">
              <ShieldAlert size={18} /> Interactions in “{result.label_b}”
            </h2>
            {result.interactions_in_b.length === 0 ? (
              <p className="text-sm text-matcha-700">No interaction found in the dataset. This does not mean the list is safe.</p>
            ) : (
              <ul className="space-y-2">
                {result.interactions_in_b.map((ia, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border border-matcha-200 bg-white p-3 text-sm shadow-soft">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${SEVERITY[ia.severity].badge}`}>
                      {SEVERITY[ia.severity].label}
                    </span>
                    <span className="capitalize text-matcha-900">
                      {ia.drug_a.name} + {ia.drug_b.name}
                    </span>
                    <span className="text-xs text-matcha-600">source: {ia.source}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-2xl border border-matcha-200 bg-matcha-50 p-4 text-sm text-matcha-800">
            <h2 className="mb-1 font-medium">Limits of this comparison</h2>
            <ul className="list-disc space-y-1 pl-5">
              {result.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
