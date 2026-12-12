import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiClient } from "../../api/client";
import type { Patient } from "../../types";
import PhotoExtractPanel from "../../components/extraction/PhotoExtractPanel";
import type { ExtractedMedication } from "../../types/extraction";

interface DrugRead {
  id: number;
  rxcui: string;
  name: string;
  tty: string;
}
interface NormalizeResult {
  query: string;
  match_type: "exact" | "approximate" | "none";
  needs_review: boolean;
  drugs: DrugRead[];
}
interface Row {
  key: number;
  name: string;
  strength: string;
  dose: string;
  frequency: string;
  duration: string;
  route: string;
  fromAi?: boolean;
  sourceText?: string;
  confidence?: number;
  aiLevel?: "high" | "medium" | "low";
  orig?: { name: string; strength: string; dose: string; frequency: string; duration: string; route: string };
  check?: NormalizeResult;
  
  checking?: boolean;
  checkError?: string;
}

let nextKey = 1;
const emptyRow = (): Row => ({
  key: nextKey++,
  name: "",
  strength: "",
  dose: "",
  frequency: "",
  duration: "",
  route: "",
});


// Ordinal buckets, NOT measured probabilities (documented limit).
const CONFIDENCE_VALUE = { high: 0.9, medium: 0.6, low: 0.3 } as const;

const FIELDS = ["name", "strength", "dose", "frequency", "duration", "route"] as const;
const isEdited = (r: Row) => !!r.orig && FIELDS.some((f) => r[f].trim() !== r.orig![f].trim());

function errMsg(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string }).msg ?? "Invalid input").join("; ");
  return "Something went wrong. Is the backend running?";
}

const nn = (s: string) => (s.trim() ? s.trim() : null);

export default function NewPrescriptionPage() {
  const { id } = useParams();
  const patientId = Number(id);
  const navigate = useNavigate();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [prescriber, setPrescriber] = useState("");
  const [issued, setIssued] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    apiClient
      .get<Patient>(`/patients/${patientId}`)
      .then((r) => setPatient(r.data))
      .catch((e) => setError(errMsg(e)));
  }, [patientId]);

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function checkName(row: Row) {
    if (row.name.trim().length < 2) return;
    update(row.key, { checking: true, checkError: undefined });
    try {
      const res = await apiClient.post<NormalizeResult>("/drugs/normalize", { term: row.name.trim() });
      update(row.key, { check: res.data, checking: false });
    } catch (e) {
      update(row.key, { checking: false, check: undefined, checkError: errMsg(e) });
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const filled = rows.filter((r) => r.name.trim());
    if (filled.length === 0) {
      setError("Add at least one medication.");
      return;
    }
    if (filled.some((r) => r.fromAi) && !verified) {
      setError("Please confirm that you checked the AI-extracted lines against the original.");
      return;
    }
    setSaving(true);
    try {
      const presc = await apiClient.post<{ id: number }>("/prescriptions/", {
        patient_id: patientId,
        prescriber_name: nn(prescriber),
        issued_date: issued || null,
        status: "confirmed",
        source: filled.some((r) => r.fromAi) ? "ocr_extraction" : "manual_entry",
      });
      for (const r of filled) {
        const med = await apiClient.post<{ id: number }>("/medications/", {
          name: r.name.trim(),
          strength: nn(r.strength),
          source: r.fromAi ? "ocr_extraction" : "manual_entry",
        });
        await apiClient.post(`/prescriptions/${presc.data.id}/items`, {
          medication_id: med.data.id,
          dose: nn(r.dose),
          frequency: nn(r.frequency),
          duration: nn(r.duration),
          route: nn(r.route),
          raw_text:
            r.fromAi && r.sourceText
              ? r.sourceText
              : [r.name, r.strength, r.dose, r.frequency].filter((x) => x.trim()).join(" "),
          confidence: r.fromAi ? (r.confidence ?? null) : null,
        });
      }
      navigate(`/patients/${patientId}?tab=overview`);
    } catch (err) {
      setError(errMsg(err));
      setSaving(false);
    }
  }


  function addExtracted(meds: ExtractedMedication[]) {
    const added: Row[] = meds.map((m) => {
      const f = {
        name: m.name ?? "",
        strength: m.strength ?? "",
        dose: m.dose ?? "",
        frequency: m.frequency ?? "",
        duration: m.duration ?? "",
        route: m.route ?? "",
      };
      return {
        ...emptyRow(),
        ...f,
        fromAi: true,
        sourceText: m.source_text,
        confidence: CONFIDENCE_VALUE[m.confidence],
        aiLevel: m.confidence,
        orig: f,
      };
    });
    setRows((rs) => [...rs.filter((r) => r.name.trim()), ...added]);
    setVerified(false);
    added.forEach((r) => void checkName(r));
  }

  const input =
    "w-full rounded-xl border border-matcha-200 bg-white px-3 py-2 text-sm text-matcha-900 outline-none focus:border-matcha-500 focus:ring-2 focus:ring-matcha-200";
  const needsCheck = rows.some((r) => r.fromAi && r.name.trim());
  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-5xl space-y-6 p-6">
      <Link to={`/patients/${patientId}`} className="inline-flex items-center gap-1 text-sm text-matcha-700 hover:underline">
        <ArrowLeft size={14} /> Back to patient
      </Link>
      <div>
        <h1 className="font-display text-3xl text-matcha-900">New prescription</h1>
        <p className="text-sm text-matcha-700">
          {patient ? `${patient.first_name} ${patient.last_name} · #${patient.id}` : "Loading patient…"}
        </p>
      </div>
      <PhotoExtractPanel labelB="this prescription" onAddMedications={addExtracted} />
      <div className="grid gap-4 rounded-2xl border border-matcha-200 bg-white p-5 shadow-soft sm:grid-cols-2">
        <label className="space-y-1 text-sm text-matcha-800">
          Prescriber (optional)
          <input className={input} value={prescriber} onChange={(e) => setPrescriber(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm text-matcha-800">
          Issue date
          <input type="date" className={input} value={issued} onChange={(e) => setIssued(e.target.value)} />
        </label>
      </div>

      <div className="space-y-4">
        {rows.map((r, i) => (
          <div key={r.key} className="space-y-3 rounded-2xl border border-matcha-200 bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-matcha-800">Medication {i + 1}</span>
                {r.fromAi && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    AI draft · {r.aiLevel} confidence
                  </span>
                )}
                {r.fromAi && isEdited(r) && (
                  <span className="rounded-full bg-matcha-100 px-2 py-0.5 text-xs font-medium text-matcha-800">
                    edited by you
                  </span>
                )}
              </div>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                  className="text-matcha-600 hover:text-red-700"
                  aria-label="Remove medication"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                className={input}
                placeholder="Drug name (brand or generic)"
                value={r.name}
                onChange={(e) => update(r.key, { name: e.target.value, check: undefined, checkError: undefined })}
                onBlur={() => void checkName(r)}
              />
              <button
                type="button"
                onClick={() => void checkName(r)}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-matcha-300 px-3 text-sm text-matcha-800 hover:bg-matcha-50"
              >
                {r.checking ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Check
              </button>
            </div>

            {r.check && r.check.match_type === "exact" && (
              <p className="flex items-center gap-2 text-sm text-matcha-700">
                <CheckCircle2 size={16} /> Recognised: {r.check.drugs.map((d) => d.name).join(" + ")}
              </p>
            )}
            {r.check && r.check.match_type === "approximate" && (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <span>
                  Not an exact match. Closest: <b>{r.check.drugs.map((d) => d.name).join(" + ")}</b>. Please verify the
                  spelling before saving.
                </span>
              </p>
            )}
            {r.check && r.check.match_type === "none" && (
              <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <span>Drug not recognised. It can still be saved, but it will appear as “not checked” in the safety check.</span>
              </p>
            )}
            {r.checkError && <p className="text-sm text-red-700">Could not check name: {r.checkError}</p>}
            {r.fromAi && r.sourceText && (
              <p className="text-xs italic text-matcha-600">
                Original words read by the AI: “{r.sourceText}” (kept unchanged as the raw text)
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-5">
              <input className={input} placeholder="Strength (500 mg)" value={r.strength} onChange={(e) => update(r.key, { strength: e.target.value })} />
              <input className={input} placeholder="Dose (1 tablet)" value={r.dose} onChange={(e) => update(r.key, { dose: e.target.value })} />
              <input className={input} placeholder="Frequency (2x/day)" value={r.frequency} onChange={(e) => update(r.key, { frequency: e.target.value })} />
              <input className={input} placeholder="Duration (7 days)" value={r.duration} onChange={(e) => update(r.key, { duration: e.target.value })} />
              <input className={input} placeholder="Route (oral)" value={r.route} onChange={(e) => update(r.key, { route: e.target.value })} />
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, emptyRow()])}
          className="inline-flex items-center gap-2 rounded-xl border border-dashed border-matcha-400 px-4 py-2 text-sm text-matcha-800 hover:bg-matcha-50"
        >
          <Plus size={16} /> Add another medication
        </button>
      </div>
      {needsCheck && (
        <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <input type="checkbox" className="mt-1" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
          I have checked every AI-extracted line against the original prescription and corrected what was wrong.
        </label>
      )}
      {error && (
        <p className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          <AlertCircle size={16} /> {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving || (needsCheck && !verified)}
        className="inline-flex items-center gap-2 rounded-xl bg-matcha-600 px-5 py-2.5 text-sm font-medium text-white shadow-soft hover:bg-matcha-700 disabled:opacity-60"
      >
        {saving && <Loader2 size={16} className="animate-spin" />}
        Save prescription
      </button>
    </form>
  );
}