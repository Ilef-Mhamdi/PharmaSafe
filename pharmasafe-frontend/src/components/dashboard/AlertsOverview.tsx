import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listOpenAlerts, listRecentAnalyses, updateAlert } from "../../api/alerts";
import { useCanWrite } from "../../hooks/useCanWrite";
import type { AnalysisSummary, SavedAlert } from "../../types/alerts";
import { Card } from "../ui/Card";

const TYPE_LABEL: Record<SavedAlert["alert_type"], string> = {
  allergy: "Allergy",
  interaction: "Interaction",
  duplicate: "Duplicate",
  omission: "Omission",
};

// Only allergies and interactions carry a severity.
function severityLabel(alert: SavedAlert): string | null {
  if (alert.alert_type !== "allergy" && alert.alert_type !== "interaction") return null;
  return alert.severity === "unknown" ? "Unclassified severity" : `${alert.severity} severity`;
}

const PREVIEW = 8;
const button =
  "rounded-xl px-3 py-1.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 disabled:opacity-50";

export function AlertsOverview({ patientNameById }: { patientNameById: Map<number, string> }) {
  const canWrite = useCanWrite();
  const [alerts, setAlerts] = useState<SavedAlert[]>([]);
  const [analyses, setAnalyses] = useState<AnalysisSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      const [openAlerts, recent] = await Promise.all([listOpenAlerts(), listRecentAnalyses()]);
      setAlerts(openAlerts);
      setAnalyses(recent);
      setError(null);
    } catch {
      setError("Alerts could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function close(id: number, status: "reviewed" | "dismissed") {
    setBusyId(id);
    try {
      await updateAlert(id, status);
      await load();
    } catch {
      await load();
      setError("The alert could not be updated. It may already have been closed.");
    } finally {
      setBusyId(null);
    }
  }

  const name = (id: number) => patientNameById.get(id) ?? `Patient #${id}`;

  // The server already sorts by priority, so patients keep that order.
  const perPatient = new Map<number, number>();
  alerts.forEach((a) => perPatient.set(a.patient_id, (perPatient.get(a.patient_id) ?? 0) + 1));

  if (loading) {
    return (
      <Card className="flex items-center gap-2 text-sm text-matcha-800">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading alerts…
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}{" "}
          <button type="button" className="font-bold underline" onClick={() => void load()}>
            Reload
          </button>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="mb-1 text-base font-semibold text-matcha-950">Open alerts ({alerts.length})</h2>
          <p className="mb-4 text-xs text-matcha-900/60">
            Potential issues from fixed rules. Minor and unrated interactions do not create alerts: see the patient&apos;s
            safety check. Pharmacist verification recommended.
          </p>
          {alerts.length === 0 ? (
            <p className="text-sm text-matcha-900/70">
              No open alerts. This does not mean that every patient is safe: only checked patients can have alerts.
            </p>
          ) : (
            <ul className="divide-y divide-matcha-100">
              {(showAll ? alerts : alerts.slice(0, PREVIEW)).map((a) => (
                <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-matcha-950">
                      <Link to={`/patients/${a.patient_id}`} className="hover:underline">
                        {name(a.patient_id)}
                      </Link>
                      <span className="ml-2 rounded-full bg-matcha-200 px-2 py-0.5 text-xs">
                        {TYPE_LABEL[a.alert_type]}
                      </span>
                      {severityLabel(a) && <span className="ml-2 text-xs text-matcha-800/70">{severityLabel(a)}</span>}
                    </p>
                    <p className="text-matcha-900/75">{a.message}</p>
                  </div>
                  {canWrite && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void close(a.id, "reviewed")}
                        className={`${button} bg-matcha-600 text-white hover:bg-matcha-700`}
                      >
                        Reviewed
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void close(a.id, "dismissed")}
                        className={`${button} text-matcha-700 hover:bg-matcha-100`}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {alerts.length > PREVIEW && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className={`${button} mt-2 text-matcha-700`}>
              {showAll ? "Show fewer" : `Show all ${alerts.length}`}
            </button>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-3 text-base font-semibold text-matcha-950">Patients to review ({perPatient.size})</h2>
            {perPatient.size === 0 ? (
              <p className="text-sm text-matcha-900/70">No patient has an open alert.</p>
            ) : (
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {[...perPatient].map(([patientId, count]) => (
                  <li key={patientId} className="flex justify-between gap-3 text-sm">
                    <Link to={`/patients/${patientId}`} className="font-medium text-matcha-950 hover:underline">
                      {name(patientId)}
                    </Link>
                    <span className="shrink-0 text-matcha-800/70">
                      {count} alert{count === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-base font-semibold text-matcha-950">Recent analyses</h2>
            {analyses.length === 0 ? (
              <p className="text-sm text-matcha-900/70">No analysis has been run yet.</p>
            ) : (
              <ul className="space-y-2">
                {analyses.map((r) => (
                  <li key={r.id} className="text-sm">
                    <Link to={`/patients/${r.patient_id}`} className="font-medium text-matcha-950 hover:underline">
                      {name(r.patient_id)}
                    </Link>
                    <p className="text-xs text-matcha-800/70">
                      {r.analysis_type === "safety_check" ? "Safety check" : "Reconciliation"} · {r.alert_count}{" "}
                      alert-level issue{r.alert_count === 1 ? "" : "s"} · open the patient for the full check ·{" "}
                      {new Date(r.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
