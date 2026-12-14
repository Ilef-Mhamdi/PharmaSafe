import axios from "axios";
import { AlertTriangle, Info, Loader2, Pill, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { runSafetyCheck } from "../../api/safety";
import type { InteractionSeverity, SafetyCheckResult } from "../../types";

const severityStyle: Record<InteractionSeverity, { label: string; badge: string; card: string }> = {
  major: { label: "Major", badge: "bg-red-600 text-white", card: "border-red-200 bg-red-50" },
  moderate: { label: "Moderate", badge: "bg-amber-500 text-white", card: "border-amber-200 bg-amber-50" },
  minor: { label: "Minor", badge: "bg-matcha-600 text-white", card: "border-matcha-200 bg-matcha-50" },
  unknown: { label: "Unrated", badge: "bg-slate-500 text-white", card: "border-slate-200 bg-slate-50" },
};

const reasonLabel: Record<string, string> = {
  none: "Not found in the drug database",
  unavailable: "Drug database unreachable, try again",
  empty: "Name missing or too short",
};

function errorMessage(err: unknown): string {
  if (axios.isAxiosError<{ detail?: unknown }>(err)) {
    if (!err.response) return "Cannot reach the server. Is the backend running?";
    const detail = err.response.data?.detail;
    if (typeof detail === "string") return detail;
  }
  return "The safety check could not be completed. Please try again.";
}

export function SafetyPanel({ patientId }: { patientId: number }) {
  const [result, setResult] = useState<SafetyCheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await runSafetyCheck(patientId));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const medName = (id: number) => result?.medications.find((m) => m.medication_id === id)?.name ?? `#${id}`;
  const medNames = (ids: number[]) => ids.map(medName).join(", ");

  const counts = result
    ? (["major", "moderate", "minor", "unknown"] as InteractionSeverity[]).map((s) => ({
        severity: s,
        count: result.interactions.filter((i) => i.severity === s).length,
      }))
    : [];
  const notChecked = result ? result.unresolved_medications.length + result.unresolved_allergies.length : 0;
  const reviewMeds = result?.medications.filter((m) => m.needs_review) ?? [];
  const nothingFound = !!result && result.interactions.length === 0 && result.allergy_alerts.length === 0;
  const isRated = (s: InteractionSeverity) => s === "major" || s === "moderate";
  const ratedInteractions = result?.interactions.filter((i) => isRated(i.severity)) ?? [];
  const otherInteractions = result?.interactions.filter((i) => !isRated(i.severity)) ?? [];
  return (
    <section
      aria-labelledby="safety-title"
      className="rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-matcha-100 text-matcha-800">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="safety-title" className="font-display text-lg font-black text-matcha-950">
              Safety check
            </h2>
            <p className="text-sm text-matcha-900/70">
              Drug interactions and allergy conflicts for this patient&apos;s current medications.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={loading}
          className="inline-flex h-10 items-center gap-2 rounded-2xl bg-matcha-700 px-4 text-sm font-extrabold text-white shadow-leaf transition-colors hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          )}
          {loading ? "Checking…" : result ? "Run again" : "Run safety check"}
        </button>
      </div>

      <div aria-live="polite" className="mt-5 space-y-4">
        {error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
            {error}
          </div>
        ) : null}

        {!result && !error && !loading ? (
          <p className="rounded-2xl border border-dashed border-matcha-300 bg-matcha-50/70 px-4 py-6 text-center text-sm text-matcha-900/70">
            Nothing checked yet. Run the safety check to review this patient&apos;s medications.
          </p>
        ) : null}

        {result ? (
          <>
            {/* summary */}
            <div className="flex flex-wrap gap-2">
              {counts.map(({ severity, count }) => (
                <span
                  key={severity}
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    count > 0 ? severityStyle[severity].badge : "bg-matcha-100 text-matcha-800"
                  }`}
                >
                  {count} {severityStyle[severity].label.toLowerCase()}
                </span>
              ))}
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  result.allergy_alerts.length > 0 ? "bg-red-600 text-white" : "bg-matcha-100 text-matcha-800"
                }`}
              >
                {result.allergy_alerts.length} allergy conflict{result.allergy_alerts.length === 1 ? "" : "s"}
              </span>
              {notChecked > 0 ? (
                <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-800">
                  {notChecked} not checked
                </span>
              ) : null}
            </div>

            {/* allergy conflicts first: highest priority */}
            {result.allergy_alerts.map((alert) => (
              <div
                key={`${alert.allergy_id}-${alert.drug.rxcui}`}
                className="flex gap-3 rounded-2xl border border-red-300 bg-red-50 p-4"
              >
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
                <div className="text-sm">
                  <p className="font-extrabold text-red-800">
                    Allergy conflict: {alert.substance}
                    <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                      {alert.allergy_severity} allergy
                    </span>
                  </p>
                  <p className="mt-1 text-red-900/80">
                    Patient is currently on <strong>{medNames(alert.medication_ids)}</strong> ({alert.drug.name}).
                  </p>
                  {alert.needs_review ? (
                    <p className="mt-1 text-xs font-semibold text-red-800">Approximate name match: please verify.</p>
                  ) : null}
                </div>
              </div>
            ))}

            {/* interactions */}
            {ratedInteractions.map((item) => {
              const style = severityStyle[item.severity];
              return (
                <div
                  key={`${item.drug_a.rxcui}-${item.drug_b.rxcui}`}
                  className={`flex gap-3 rounded-2xl border p-4 ${style.card}`}
                >
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-matcha-900/70" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-extrabold text-matcha-950">
                      {item.drug_a.name} + {item.drug_b.name}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${style.badge}`}>
                        {style.label}
                      </span>
                    </p>
                    <p className="mt-1 text-matcha-900/75">
                      From: {medNames(item.medication_ids)}. Source: {item.source.toUpperCase()}.
                    </p>
                  </div>
                </div>
              );
            })}
            {otherInteractions.length > 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <h3 className="flex items-start gap-2 font-extrabold text-slate-800">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  Unrated or minor interactions (unrated means the source gives no clinical rating; verification by a
                  pharmacist is recommended)
                </h3>
                <ul className="mt-2 space-y-2 text-slate-700">
                  {otherInteractions.map((item) => (
                    <li key={`${item.drug_a.rxcui}-${item.drug_b.rxcui}`}>
                      <p className="font-semibold">
                        {item.drug_a.name} + {item.drug_b.name} · {severityStyle[item.severity].label}
                      </p>
                      <p className="text-xs">
                        From: {medNames(item.medication_ids)}. Source: {item.source.toUpperCase()}.
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {nothingFound ? (
              <p className="rounded-2xl border border-matcha-200 bg-matcha-50 px-4 py-3 text-sm text-matcha-900">
                No interactions or allergy conflicts were found in the data available.
                This does not mean the medications are safe.
              </p>
            ) : null}

            {/* matches to double-check */}
            {reviewMeds.length > 0 ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
                <p className="flex items-center gap-2 font-extrabold text-amber-900">
                  <Info className="h-4 w-4" aria-hidden="true" /> Needs review (approximate match)
                </p>
                <ul className="mt-1 list-disc pl-6 text-amber-900/85">
                  {reviewMeds.map((m) => (
                    <li key={m.medication_id}>
                      “{m.name}” was read as {m.drugs.map((d) => d.name).join(", ")}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* not checked */}
            {notChecked > 0 ? (
              <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4 text-sm">
                <p className="font-extrabold text-slate-800">Not checked</p>
                <ul className="mt-1 list-disc pl-6 text-slate-700">
                  {result.unresolved_medications.map((u) => (
                    <li key={`m-${u.id}`}>
                      Medication “{u.name}”: {reasonLabel[u.reason] ?? u.reason}
                    </li>
                  ))}
                  {result.unresolved_allergies.map((u) => (
                    <li key={`a-${u.id}`}>
                      Allergy “{u.name}”: {reasonLabel[u.reason] ?? u.reason}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* what was checked */}
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-matcha-800/80">
                Current medications checked ({result.medications.length})
              </p>
              {result.medications.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {result.medications.map((m) => (
                    <span
                      key={m.medication_id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-matcha-200 bg-matcha-50 px-3 py-1 text-xs font-semibold text-matcha-900"
                    >
                      <Pill className="h-3 w-3" aria-hidden="true" />
                      {m.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-matcha-900/70">This patient has no current medications on record.</p>
              )}
            </div>

            {/* always visible */}
            <div className="rounded-2xl border border-matcha-200 bg-matcha-100/60 p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-matcha-900">Limits of this check</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs leading-5 text-matcha-900/80">
                {result.limitations.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] text-matcha-900/60">
                Checked {new Date(result.checked_at).toLocaleString()}.
              </p>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}