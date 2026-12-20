import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  CalendarDays,
  ClipboardList,
  Loader2,
  Pill,
  Plus,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { createAllergy, listAllergies } from "../../api/allergies";
import { listMedicationEvents } from "../../api/medicationEvents";
import { listMedications } from "../../api/medications";
import { getPatient } from "../../api/patients";
import { listPrescriptions } from "../../api/prescriptions";
import { SafetyPanel } from "../../components/safety/SafetyPanel";
import { PatientReactionsPanel } from "../../components/pharmacovigilance/PatientReactionsPanel";
import { SimilarCasesPanel } from "../../components/similarCases/SimilarCasesPanel";
import { useCanWrite } from "../../hooks/useCanWrite";
import type {
  Allergy,
  AllergySeverity,
  Medication,
  MedicationEvent,
  MedicationEventType,
  Patient,
  Prescription,
} from "../../types";

type TabKey = "overview" | "prescriptions" | "timeline" | "allergies" | "similar";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "prescriptions", label: "Prescriptions" },
  { key: "timeline", label: "Timeline" },
  { key: "allergies", label: "Allergies" },
  { key: "similar", label: "Similar cases" },
];

const EVENT_STYLE: Record<MedicationEventType, { label: string; dot: string }> = {
  started: { label: "Started", dot: "bg-matcha-500" },
  stopped: { label: "Stopped", dot: "bg-slate-400" },
  dose_changed: { label: "Dose changed", dot: "bg-amber-500" },
  adverse_reaction: { label: "Adverse reaction", dot: "bg-red-500" },
};

const ALLERGY_BADGE: Record<AllergySeverity, string> = {
  mild: "bg-matcha-200 text-matcha-900",
  moderate: "bg-amber-200 text-amber-900",
  severe: "bg-red-600 text-white",
  unknown: "bg-slate-200 text-slate-800",
};

function formatDate(value: string | null): string {
  if (!value) return "No date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

function ageFrom(dateOfBirth: string | null): string | null {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return `${age} years`;
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-matcha-300 bg-matcha-50/70 px-4 py-8 text-center text-sm text-matcha-900/70">
      <Icon className="h-6 w-6 text-matcha-500" aria-hidden="true" />
      {text}
    </div>
  );
}

export default function PatientProfilePage() {
  const { id } = useParams();
  const patientId = Number(id);
  const canWrite = useCanWrite();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "overview";

  const [patient, setPatient] = useState<Patient | null>(null);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [events, setEvents] = useState<MedicationEvent[]>([]);
  const [allergies, setAllergies] = useState<Allergy[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!Number.isInteger(patientId) || patientId <= 0) {
      setError("This patient link is not valid.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [p, rx, ev, al, meds] = await Promise.all([
        getPatient(patientId),
        listPrescriptions(patientId),
        listMedicationEvents(patientId),
        listAllergies(patientId),
        listMedications({ limit: 500 }),
      ]);
      setPatient(p);
      setPrescriptions(rx);
      setEvents(ev);
      setAllergies(al);
      setMedications(meds);
    } catch {
      setError("We could not load this patient. Check that the backend is running and the patient exists.");
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const medName = useMemo(() => {
    const map = new Map(medications.map((m) => [m.id, m.strength ? `${m.name} ${m.strength}` : m.name]));
    return (medicationId: number) => map.get(medicationId) ?? `Medication #${medicationId}`;
  }, [medications]);

  const sortedPrescriptions = useMemo(
    () => [...prescriptions].sort((a, b) => (b.issued_date ?? "").localeCompare(a.issued_date ?? "")),
    [prescriptions],
  );
  const sortedEvents = useMemo(
    () => [...events].sort((a, b) => b.event_date.localeCompare(a.event_date)),
    [events],
  );
  const draftCount = prescriptions.filter((p) => p.status === "draft").length;

  // ---- add allergy form ----
  const [substance, setSubstance] = useState("");
  const [severity, setSeverity] = useState<AllergySeverity>("unknown");
  const [reaction, setReaction] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const addAllergy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (substance.trim().length < 2) {
      setFormError("Please enter the substance (at least 2 characters).");
      return;
    }
    setSaving(true);
    try {
      await createAllergy({
        patient_id: patientId,
        substance: substance.trim(),
        reaction_description: reaction.trim() || null,
        severity,
      });
      setSubstance("");
      setReaction("");
      setSeverity("unknown");
      setAllergies(await listAllergies(patientId));
    } catch {
      setFormError("The allergy could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-16 text-matcha-800" role="status">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading patient…
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="mx-auto max-w-xl p-6">
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">{error ?? "Patient not found."}</p>
            <div className="mt-3 flex gap-3">
              <button type="button" onClick={() => void load()} className="rounded-xl bg-red-700 px-3 py-1.5 text-xs font-bold text-white">
                Try again
              </button>
              <Link to="/patients" className="rounded-xl border border-red-300 px-3 py-1.5 text-xs font-bold">
                Back to patients
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const fullName = `${patient.first_name} ${patient.last_name}`;
  const initials = `${patient.first_name.charAt(0)}${patient.last_name.charAt(0)}`.toUpperCase();
  const age = ageFrom(patient.date_of_birth);

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      {/* header */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className="flex h-14 w-14 items-center justify-center rounded-2xl bg-matcha-200 font-display text-xl font-black text-matcha-900"
            >
              {initials}
            </span>
            <div>
              <h1 className="font-display text-2xl font-black tracking-tight text-matcha-950">{fullName}</h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-matcha-900/70">
                {age ? <span>{age}</span> : null}
                {patient.date_of_birth ? <span>Born {formatDate(patient.date_of_birth)}</span> : null}
                {patient.sex ? (
                  <span className="rounded-full bg-matcha-100 px-2 py-0.5 text-xs font-bold text-matcha-900">{patient.sex}</span>
                ) : null}
              </p>
              {allergies.length > 0 ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-red-700">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {allergies.length} known allerg{allergies.length === 1 ? "y" : "ies"}
                </p>
              ) : null}
              {draftCount > 0 ? (
                <p className="mt-1 text-xs font-bold text-amber-700">
                  {draftCount} prescription{draftCount === 1 ? "" : "s"} awaiting review
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canWrite && (
            <Link
              to={`/patients/${patient.id}/prescriptions/new`}
              className="inline-flex h-10 items-center gap-2 rounded-2xl bg-matcha-700 px-4 text-sm font-extrabold text-white shadow-leaf hover:bg-matcha-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> New prescription
            </Link>
            )}
            <Link
              to={`/patients/${patient.id}/reconcile`}
              className="inline-flex h-10 items-center gap-2 rounded-2xl border-2 border-matcha-200 px-4 text-sm font-bold text-matcha-900 hover:bg-matcha-50"
            >
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" /> Reconcile medications
            </Link>
            <Link
              to="/patients"
              className="inline-flex h-10 items-center gap-2 rounded-2xl border-2 border-matcha-200 px-4 text-sm font-bold text-matcha-900 hover:bg-matcha-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Patients
            </Link>
          </div>
        </div>
      </Card>

      {/* tabs */}
      <div role="tablist" aria-label="Patient sections" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setSearchParams(t.key === "overview" ? {} : { tab: t.key })}
            className={`rounded-full px-4 py-2 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 ${
              tab === t.key
                ? "bg-matcha-700 text-white shadow-soft"
                : "border border-matcha-200 bg-white/70 text-matcha-900 hover:bg-matcha-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* overview */}
      {tab === "overview" ? (
        <div className="space-y-5">
          <SafetyPanel patientId={patient.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: "Prescriptions", value: prescriptions.length, icon: ClipboardList },
              { label: "Timeline events", value: events.length, icon: CalendarDays },
              { label: "Allergies", value: allergies.length, icon: ShieldAlert },
            ].map(({ label, value, icon: Icon }) => (
              <Card key={label} className="flex items-center gap-3 !p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-matcha-100 text-matcha-800">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-xl font-black text-matcha-950">{value}</p>
                  <p className="text-xs font-semibold text-matcha-900/70">{label}</p>
                </div>
              </Card>
            ))}
          </div>
          <PatientReactionsPanel patientId={patient.id} />
        </div>
      ) : null}

      {/* prescriptions */}
      {tab === "prescriptions" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-black text-matcha-950">Prescriptions</h2>
              <p className="mt-1 text-sm text-matcha-900/70">
                View and manage this patient’s prescriptions.
              </p>
            </div>
            {canWrite && (
            <Link
              to={`/patients/${patient.id}/prescriptions/new`}
              className="inline-flex items-center gap-2 rounded-xl bg-matcha-600 px-4 py-2 text-sm font-medium text-white hover:bg-matcha-700"
            >
              <Plus size={16} /> New prescription
            </Link>
            )}
          </div>
          {sortedPrescriptions.length === 0 ? (
            <Empty icon={ClipboardList} text="No prescriptions yet for this patient." />
          ) : (
            sortedPrescriptions.map((rx) => (
              <Card key={rx.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-matcha-950">{formatDate(rx.issued_date)}</p>
                    <p className="text-sm text-matcha-900/70">
                      {rx.prescriber_name ? `Prescriber: ${rx.prescriber_name}` : "Prescriber not recorded"} ·{" "}
                      {rx.items.length} item{rx.items.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      rx.status === "confirmed" ? "bg-matcha-200 text-matcha-900" : "bg-amber-200 text-amber-900"
                    }`}
                  >
                    {rx.status === "confirmed" ? "Confirmed" : "Draft: awaiting review"}
                  </span>
                </div>
                {rx.items.length > 0 ? (
                  <ul className="mt-3 divide-y divide-matcha-100">
                    {rx.items.map((item) => (
                      <li key={item.id} className="flex items-start gap-3 py-2 text-sm">
                        <Pill className="mt-0.5 h-4 w-4 shrink-0 text-matcha-600" aria-hidden="true" />
                        <div>
                          <p className="font-bold text-matcha-950">{medName(item.medication_id)}</p>
                          <p className="text-matcha-900/70">
                            {[item.dose, item.frequency, item.duration, item.route].filter(Boolean).join(" · ") ||
                              "No dosing details"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            ))
          )}
        </div>
      ) : null}

      {/* timeline */}
      {tab === "timeline" ? (
        sortedEvents.length === 0 ? (
          <Empty icon={CalendarDays} text="No medication events recorded yet." />
        ) : (
          <Card>
            <ol className="space-y-4">
              {sortedEvents.map((ev) => {
                const style = EVENT_STYLE[ev.event_type];
                return (
                  <li key={ev.id} className="flex gap-3">
                    <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
                    <div className="text-sm">
                      <p className="font-bold text-matcha-950">
                        {style.label}: {medName(ev.medication_id)}
                        {ev.dose ? <span className="font-medium text-matcha-900/70"> ({ev.dose})</span> : null}
                      </p>
                      <p className="text-xs text-matcha-900/60">{formatDate(ev.event_date)}</p>
                      {ev.notes ? <p className="mt-0.5 text-matcha-900/80">{ev.notes}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        )
      ) : null}

      {/* similar cases (cahier 6.8) */}
      {tab === "similar" ? <SimilarCasesPanel patientId={patient.id} /> : null}

      {/* allergies */}
      {tab === "allergies" ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
          <div className="space-y-3">
            {allergies.length === 0 ? (
              <Empty icon={ShieldAlert} text="No allergies recorded. Add one if the patient reports any." />
            ) : (
              allergies.map((a) => (
                <Card key={a.id} className="!p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-matcha-950">{a.substance}</p>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${ALLERGY_BADGE[a.severity]}`}>
                      {a.severity}
                    </span>
                  </div>
                  {a.reaction_description ? <p className="mt-1 text-sm text-matcha-900/75">{a.reaction_description}</p> : null}
                </Card>
              ))
            )}
          </div>

          <Card className="h-fit">
            <h2 className="font-display text-base font-black text-matcha-950">Add an allergy</h2>
            <form onSubmit={addAllergy} noValidate className="mt-3 space-y-3">
              <div>
                <label htmlFor="allergy-substance" className="mb-1 block text-xs font-bold text-matcha-900">
                  Substance
                </label>
                <input
                  id="allergy-substance"
                  value={substance}
                  onChange={(e) => setSubstance(e.target.value)}
                  placeholder="e.g. penicillin"
                  className="w-full rounded-xl border-2 border-matcha-200 bg-white/90 px-3 py-2 text-sm focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                />
              </div>
              <div>
                <label htmlFor="allergy-severity" className="mb-1 block text-xs font-bold text-matcha-900">
                  Severity
                </label>
                <select
                  id="allergy-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as AllergySeverity)}
                  className="w-full rounded-xl border-2 border-matcha-200 bg-white/90 px-3 py-2 text-sm focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                >
                  <option value="unknown">Unknown</option>
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
              </div>
              <div>
                <label htmlFor="allergy-reaction" className="mb-1 block text-xs font-bold text-matcha-900">
                  Reaction (optional)
                </label>
                <input
                  id="allergy-reaction"
                  value={reaction}
                  onChange={(e) => setReaction(e.target.value)}
                  placeholder="e.g. rash"
                  className="w-full rounded-xl border-2 border-matcha-200 bg-white/90 px-3 py-2 text-sm focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                />
              </div>
              {formError ? (
                <p role="alert" className="text-xs font-semibold text-red-700">
                  {formError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl bg-matcha-700 text-sm font-extrabold text-white hover:bg-matcha-800 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                {saving ? "Saving…" : "Add allergy"}
              </button>
            </form>
          </Card>
        </div>
      ) : null}
    </div>
  );
}