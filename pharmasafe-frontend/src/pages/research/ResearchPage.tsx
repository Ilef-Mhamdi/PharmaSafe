import { useEffect, useState } from "react";
import { downloadResearchCsv, getResearchSummary, type ResearchSummary } from "../../api/research";
import { Card } from "../../components/ui/Card";
import { PageHeader } from "../../components/ui/PageHeader";

const buttonClass =
  "rounded-xl bg-matcha-700 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60";

function pct(part: number, total: number): string {
  return total > 0 ? `${Math.round((part / total) * 100)}%` : "n/a";
}

export default function ResearchPage() {
  const [data, setData] = useState<ResearchSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getResearchSummary()
      .then(setData)
      .catch(() => setError("The summary could not be loaded."));
  }, []);

  const download = async (path: string, filename: string) => {
    setBusy(filename);
    setError(null);
    try {
      await downloadResearchCsv(path, filename);
    } catch {
      setError("The download failed. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const n = data?.normalization_coverage;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Research"
        description="Read-only area: aggregate figures and anonymized exports only. No identifiable patient data."
      />

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">Dataset size (all synthetic)</h2>
        {data ? (
          <ul className="space-y-1 text-sm text-matcha-950">
            <li>{data.counts.patients} patients</li>
            <li>{data.counts.prescriptions} prescriptions</li>
            <li>{data.counts.medication_events} medication events</li>
            <li>{data.counts.allergies} allergies</li>
          </ul>
        ) : (
          <p className="text-sm text-matcha-900/75">Loading…</p>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">
          Medication name normalization (Synthea import)
        </h2>
        <p className="mb-3 text-sm text-matcha-900/75">
          This is coverage, not accuracy: it shows how many names could be linked to a reference
          code, not whether each link is correct. Accuracy has not been measured yet.
        </p>
        {n ? (
          <ul className="space-y-1 text-sm text-matcha-950">
            <li>
              {n.single_ingredient_code} of {n.total} linked to one RxNorm ingredient (
              {pct(n.single_ingredient_code, n.total)})
            </li>
            <li>
              {n.multi_ingredient_name_only} of {n.total} multi-ingredient, name normalized without a
              single code ({pct(n.multi_ingredient_name_only, n.total)})
            </li>
            <li>
              {n.unresolved} of {n.total} not resolved ({pct(n.unresolved, n.total)})
            </li>
          </ul>
        ) : (
          <p className="text-sm text-matcha-900/75">Loading…</p>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">Other evaluation metrics</h2>
        <p className="text-sm text-matcha-900/75">
          Not yet measured. Results will appear here only after they have actually been measured.
        </p>
      </Card>

      <Card>
        <h2 className="mb-2 text-base font-semibold text-matcha-950">Anonymized export (CSV)</h2>
        <p className="mb-3 text-sm text-matcha-900/75">
          Patients appear as scrambled codes with an age band. Names, birth dates, exact event dates
          and free-text notes are left out. Re-identification risk is reduced, not eliminated.
          Downloads are recorded in the audit log.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={buttonClass}
            disabled={busy !== null}
            onClick={() => download("/research/export/patients.csv", "pharmasafe_patients_anonymized.csv")}
          >
            Download patients
          </button>
          <button
            type="button"
            className={buttonClass}
            disabled={busy !== null}
            onClick={() =>
              download("/research/export/medication-events.csv", "pharmasafe_medication_events_anonymized.csv")
            }
          >
            Download medication events
          </button>
        </div>
      </Card>
    </div>
  );
}