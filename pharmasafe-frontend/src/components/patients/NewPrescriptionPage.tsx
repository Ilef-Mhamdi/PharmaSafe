import { ArrowLeft, Info, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getPatient } from "../../api/patients";
import {
  addPrescriptionItem,
  confirmPrescription,
  createPrescription,
} from "../../api/prescriptions";
import { MedicationCombobox } from "../../components/prescriptions/MedicationCombobox";
import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Skeleton } from "../../components/ui/Skeleton";
import type { Medication, Patient } from "../../types";

type LoadState = "loading" | "ready" | "error" | "not-found";

type SaveStage =
  | "creating-prescription"
  | "adding-items"
  | "confirming"
  | "done";

interface LineDraft {
  key: string;
  medication: Medication | null;
  dose: string;
  frequency: string;
  duration: string;
  route: string;
  rawText: string;
}

const FREQUENCY_SUGGESTIONS = [
  "1x/day",
  "2x/day",
  "3x/day",
  "every 8 hours",
  "as needed",
];

const ROUTE_OPTIONS = [
  { value: "", label: "Select route" },
  { value: "oral", label: "Oral" },
  { value: "topical", label: "Topical" },
  { value: "injection", label: "Injection" },
  { value: "inhalation", label: "Inhalation" },
  { value: "other", label: "Other" },
];

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function createEmptyLine(): LineDraft {
  return {
    key: Math.random().toString(36).slice(2, 9),
    medication: null,
    dose: "",
    frequency: "",
    duration: "",
    route: "",
    rawText: "",
  };
}

function getInitials(patient: Patient): string {
  const first = patient.first_name?.charAt(0) ?? "";
  const last = patient.last_name?.charAt(0) ?? "";
  const initials = `${first}${last}`.trim();
  return initials ? initials.toUpperCase() : "?";
}

function computeAge(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

const stageMessage: Record<SaveStage, string> = {
  "creating-prescription": "Creating the prescription record…",
  "adding-items": "Adding medication lines…",
  confirming: "Confirming the prescription…",
  done: "Done.",
};

export function NewPrescriptionPage() {
  const { id } = useParams<{ id: string }>();
  const patientId = Number(id);
  const navigate = useNavigate();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [state, setState] = useState<LoadState>("loading");

  const [prescriberName, setPrescriberName] = useState("");
  const [issuedDate, setIssuedDate] = useState(todayIso());
  const [lines, setLines] = useState<LineDraft[]>([createEmptyLine()]);

  const [saving, setSaving] = useState(false);
  const [saveStage, setSaveStage] = useState<SaveStage | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, boolean>>({});

  const createdPrescriptionIdRef = useRef<number | null>(null);
  const addedItemKeysRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!Number.isFinite(patientId)) {
      setState("not-found");
      return;
    }
    setState("loading");
    try {
      const data = await getPatient(patientId);
      setPatient(data);
      setState("ready");
    } catch (err) {
      const status =
        typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { status?: number } }).response?.status
          : undefined;
      setState(status === 404 ? "not-found" : "error");
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const age = useMemo(
    () => (patient ? computeAge(patient.date_of_birth) : null),
    [patient]
  );

  const updateLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line))
    );
  };

  const addLine = () => {
    setLines((prev) => [...prev, createEmptyLine()]);
  };

  const removeLine = (key: string) => {
    setLines((prev) =>
      prev.length <= 1 ? prev : prev.filter((line) => line.key !== key)
    );
    addedItemKeysRef.current.delete(key);
  };

  const validate = (): boolean => {
    const errors: Record<string, boolean> = {};
    lines.forEach((line) => {
      if (!line.medication) {
        errors[line.key] = true;
      }
    });
    setRowErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError(
        "Each medication line needs a selected medication before saving."
      );
      return false;
    }
    setFormError(null);
    return true;
  };

  const runSave = async (confirmAfter: boolean) => {
    if (!patient) return;
    if (!validate()) return;

    setSaving(true);
    setFormError(null);

    try {
      if (createdPrescriptionIdRef.current === null) {
        setSaveStage("creating-prescription");
        const created = await createPrescription({
          patient_id: patient.id,
          prescriber_name: prescriberName.trim() || undefined,
          issued_date: issuedDate || undefined,
        });
        createdPrescriptionIdRef.current = created.id;
      }

      const prescriptionId = createdPrescriptionIdRef.current;
      if (prescriptionId === null) {
        throw new Error("Prescription was not created.");
      }

      setSaveStage("adding-items");
      for (const line of lines) {
        if (addedItemKeysRef.current.has(line.key)) continue;
        if (!line.medication) continue;
        await addPrescriptionItem(prescriptionId, {
          medication_id: line.medication.id,
          dose: line.dose.trim() || undefined,
          frequency: line.frequency.trim() || undefined,
          duration: line.duration.trim() || undefined,
          route: line.route || undefined,
        });
        addedItemKeysRef.current.add(line.key);
      }

      if (confirmAfter) {
        setSaveStage("confirming");
        await confirmPrescription(prescriptionId);
      }

      setSaveStage("done");
      navigate(`/patients/${patient.id}?tab=prescriptions`, { replace: true });
    } catch {
      const stage = saveStage ?? "creating-prescription";
      setFormError(
        `We could not finish saving at the step: ${stageMessage[stage]} You can retry; already saved steps will not be repeated.`
      );
    } finally {
      setSaving(false);
      setSaveStage(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSave(false);
  };

  if (state === "loading") {
    return (
      <div className="space-y-6">
        <Card>
          <div className="flex items-center gap-4">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="mt-2 h-4 w-32" />
            </div>
          </div>
        </Card>
        <Card>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-3 h-10 w-full rounded-xl" />
        </Card>
        <Card>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="mt-3 h-32 w-full rounded-xl" />
        </Card>
      </div>
    );
  }

  if (state === "not-found") {
    return (
      <Card>
        <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
          <h1 className="text-base font-semibold text-slate-800">
            Patient not found
          </h1>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            We could not find a patient record for this identifier.
          </p>
          <div className="mt-5">
            <Link
              to="/patients"
              className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to patients
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  if (state === "error" || !patient) {
    return (
      <Card>
        <ErrorState onRetry={() => void load()} />
      </Card>
    );
  }

  return (
    <form className="space-y-6 pb-28" onSubmit={handleSubmit} noValidate>
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
              {getInitials(patient)}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-800">
                {patient.first_name} {patient.last_name}
              </p>
              <p className="text-xs text-slate-500">
                {age === null ? "Age not recorded" : `${age} y`}
                {patient.sex ? ` · ${patient.sex}` : ""} · Patient #
                {patient.id}
              </p>
            </div>
          </div>
          <Link
            to={`/patients/${patient.id}?tab=prescriptions`}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Cancel
          </Link>
        </div>
      </Card>

      <div>
        <h1 className="text-xl font-bold text-brand-800 sm:text-2xl">
          New prescription
        </h1>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-brand-700">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-brand-800 sm:text-sm">
          Saved as a draft until a pharmacist confirms it. The same review
          screen will later receive OCR-extracted data.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Prescription details"
          subtitle="Optional context for the review screen."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="prescriber-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Prescriber name
            </label>
            <input
              id="prescriber-name"
              type="text"
              value={prescriberName}
              onChange={(e) => setPrescriberName(e.target.value)}
              placeholder="e.g. Dr. A. Rivera"
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            />
            <p className="mt-1 text-xs text-slate-500">Optional.</p>
          </div>
          <div>
            <label
              htmlFor="issued-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Issue date
            </label>
            <input
              id="issued-date"
              type="date"
              value={issuedDate}
              onChange={(e) => setIssuedDate(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Medication lines"
          subtitle="Each line will be checked by a pharmacist before confirmation."
        />

        <datalist id="frequency-suggestions">
          {FREQUENCY_SUGGESTIONS.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>

        <div className="space-y-4">
          {lines.map((line, index) => {
            const hasError = Boolean(rowErrors[line.key]);
            return (
              <div
                key={line.key}
                className="rounded-2xl border border-brand-100 p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">
                    Line {index + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length <= 1}
                    aria-label={`Remove line ${index + 1}`}
                    className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <MedicationCombobox
                    value={line.medication}
                    onChange={(medication) => {
                      updateLine(line.key, { medication });
                      if (medication) {
                        setRowErrors((prev) => {
                          if (!prev[line.key]) return prev;
                          const next = { ...prev };
                          delete next[line.key];
                          return next;
                        });
                      }
                    }}
                    ariaInvalid={hasError}
                    ariaDescribedBy={
                      hasError ? `line-error-${line.key}` : undefined
                    }
                  />

                  <div>
                    <label
                      htmlFor={`dose-${line.key}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Dose
                    </label>
                    <input
                      id={`dose-${line.key}`}
                      type="text"
                      value={line.dose}
                      onChange={(e) =>
                        updateLine(line.key, { dose: e.target.value })
                      }
                      placeholder="e.g. 500 mg"
                      className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`frequency-${line.key}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Frequency
                    </label>
                    <input
                      id={`frequency-${line.key}`}
                      type="text"
                      list="frequency-suggestions"
                      value={line.frequency}
                      onChange={(e) =>
                        updateLine(line.key, { frequency: e.target.value })
                      }
                      placeholder="e.g. 2x/day"
                      className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`duration-${line.key}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Duration
                    </label>
                    <input
                      id={`duration-${line.key}`}
                      type="text"
                      value={line.duration}
                      onChange={(e) =>
                        updateLine(line.key, { duration: e.target.value })
                      }
                      placeholder="e.g. 7 days"
                      className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`route-${line.key}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Route
                    </label>
                    <select
                      id={`route-${line.key}`}
                      value={line.route}
                      onChange={(e) =>
                        updateLine(line.key, { route: e.target.value })
                      }
                      className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    >
                      {ROUTE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-2">
                    <label
                      htmlFor={`raw-text-${line.key}`}
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Original text as written (optional)
                    </label>
                    <textarea
                      id={`raw-text-${line.key}`}
                      rows={2}
                      value={line.rawText}
                      onChange={(e) =>
                        updateLine(line.key, { rawText: e.target.value })
                      }
                      placeholder="Preserved for reference"
                      className="w-full resize-y rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    />
                  </div>
                </div>

                {hasError ? (
                  <p
                    id={`line-error-${line.key}`}
                    className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                  >
                    Please select a medication for this line.
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <Button type="button" variant="secondary" onClick={addLine}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add line
          </Button>
        </div>
      </Card>

      {formError ? (
        <p
          role="alert"
          className="rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {formError}
        </p>
      ) : null}

      {saving && saveStage ? (
        <p className="text-xs text-slate-500">{stageMessage[saveStage]}</p>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-brand-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => void runSave(true)}
          >
            Save and confirm
          </Button>
          <Button type="submit" loading={saving}>
            Save as draft
          </Button>
        </div>
      </div>
    </form>
  );
}