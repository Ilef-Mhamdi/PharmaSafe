import {
  ArrowLeft,
  ClipboardList,
  FileText,
  Lock,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { listAllergies } from "../../api/allergies";
import { listMedicationEvents } from "../../api/medicationEvents";
import { listMedications } from "../../api/medications";
import { getPatient } from "../../api/patients";
import { listPrescriptions } from "../../api/prescriptions";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState } from "../../components/ui/ErrorState";
import { Skeleton } from "../../components/ui/Skeleton";
import type {
  Allergy,
  Medication,
  MedicationEvent,
  Patient,
  Prescription,
} from "../../types";
import { AllergiesTab } from "./tabs/AllergiesTab";
import { MedicationsTab } from "./tabs/MedicationsTab";
import { OverviewTab } from "./tabs/OverviewTab";
import { PrescriptionsTab } from "./tabs/PrescriptionsTab";
import { TimelineTab } from "./tabs/TimelineTab";

type LoadState = "loading" | "ready" | "error" | "not-found";

type TabKey =
  | "overview"
  | "medications"
  | "timeline"
  | "allergies"
  | "prescriptions";

interface TabDef {
  key: TabKey;
  label: string;
}

const TABS: TabDef[] = [
  { key: "overview", label: "Overview" },
  { key: "medications", label: "Medications" },
  { key: "timeline", label: "Timeline" },
  { key: "allergies", label: "Allergies" },
  { key: "prescriptions", label: "Prescriptions" },
];

const VALID_TABS: TabKey[] = TABS.map((tab) => tab.key);

function isTabKey(value: string | null): value is TabKey {
  return value !== null && (VALID_TABS as string[]).includes(value);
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

function formatDate(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function PatientProfilePage() {
  const { id } = useParams<{ id: string }>();
  const patientId = Number(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [events, setEvents] = useState<MedicationEvent[]>([]);
  const [allergies, setAllergies] = useState<Allergy[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [state, setState] = useState<LoadState>("loading");

  const load = useCallback(async () => {
    if (!Number.isFinite(patientId)) {
      setState("not-found");
      return;
    }
    setState("loading");
    try {
      const [patientData, prescriptionsData, eventsData, allergiesData, medsData] =
        await Promise.all([
          getPatient(patientId),
          listPrescriptions(patientId),
          listMedicationEvents(patientId),
          listAllergies(patientId),
          listMedications({ limit: 500 }),
        ]);

      setPatient(patientData);
      setPrescriptions(prescriptionsData);
      setEvents(eventsData);
      setAllergies(allergiesData);
      setMedications(medsData);
      setState("ready");
    } catch (err) {
      const status =
        typeof err === "object" && err !== null && "response" in err
          ? (err as { response?: { status?: number } }).response?.status
          : undefined;
      if (status === 404) {
        setState("not-found");
      } else {
        setState("error");
      }
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const rawTab = searchParams.get("tab");
  const activeTab: TabKey = isTabKey(rawTab) ? rawTab : "overview";

  const setActiveTab = (tab: TabKey) => {
    setSearchParams({ tab }, { replace: true });
  };

  const severeAllergiesCount = useMemo(
    () => allergies.filter((a) => a.severity === "severe").length,
    [allergies]
  );

  const draftPrescriptionsCount = useMemo(
    () => prescriptions.filter((p) => p.status === "draft").length,
    [prescriptions]
  );

  const counts: Record<TabKey, number> = useMemo(
    () => ({
      overview: 0,
      medications: medications.length,
      timeline: events.length,
      allergies: allergies.length,
      prescriptions: prescriptions.length,
    }),
    [medications.length, events.length, allergies.length, prescriptions.length]
  );

  if (state === "loading") {
    return (
      <div className="space-y-6">
        <Card>
          <div className="flex items-center gap-4">
            <Skeleton className="h-16 w-16 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-6 w-56" />
              <Skeleton className="mt-2 h-4 w-72" />
            </div>
            <Skeleton className="h-10 w-40 rounded-xl" />
          </div>
        </Card>
        <Card>
          <div className="flex gap-4">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-24" />
          </div>
        </Card>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-5/6" />
          </Card>
          <Card>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-4/6" />
          </Card>
          <Card>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-3 h-4 w-full" />
            <Skeleton className="mt-2 h-4 w-3/6" />
          </Card>
        </div>
      </div>
    );
  }

  if (state === "not-found") {
    return (
      <Card>
        <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-brand-100">
            <Stethoscope
              className="h-9 w-9 text-brand-600"
              aria-hidden="true"
            />
          </div>
          <h1 className="text-base font-semibold text-slate-800">
            Patient not found
          </h1>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            We could not find a patient record for this identifier. It may have
            been removed or the link may be incomplete.
          </p>
          <div className="mt-5">
            <Button variant="secondary" onClick={() => navigate("/patients")}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to patients
            </Button>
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

  const age = computeAge(patient.date_of_birth);

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-700">
              {getInitials(patient)}
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold text-slate-800">
                {patient.first_name} {patient.last_name}
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                {age === null ? "Age not recorded" : `${age} y`} ·{" "}
                {patient.sex ? patient.sex : "Sex not recorded"} ·{" "}
                {formatDate(patient.date_of_birth)}
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Patient #{patient.id}
              </p>
              {severeAllergiesCount > 0 || draftPrescriptionsCount > 0 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {severeAllergiesCount > 0 ? (
                    <Badge
                      tone="danger"
                      icon={
                        <ShieldCheck
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      }
                    >
                      {severeAllergiesCount} severe{" "}
                      {severeAllergiesCount === 1 ? "allergy" : "allergies"}
                    </Badge>
                  ) : null}
                  {draftPrescriptionsCount > 0 ? (
                    <Badge
                      tone="warning"
                      icon={
                        <ClipboardList
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      }
                    >
                      {draftPrescriptionsCount} prescription
                      {draftPrescriptionsCount === 1 ? "" : "s"} awaiting review
                    </Badge>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              onClick={() =>
                navigate(`/patients/${patient.id}/prescriptions/new`)
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New prescription
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate("/patients")}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to patients
            </Button>
          </div>
        </div>
      </Card>

      <div className="border-b border-brand-100">
        <div
          role="tablist"
          aria-label="Patient sections"
          className="flex gap-1 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const isActive = tab.key === activeTab;
            const count = counts[tab.key];
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`relative shrink-0 rounded-t-xl px-4 py-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                  isActive
                    ? "text-brand-600"
                    : "text-slate-500 hover:text-brand-600"
                }`}
              >
                <span className="flex items-center gap-2">
                  {tab.label}
                  {tab.key !== "overview" ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-xs ${
                        isActive
                          ? "bg-brand-100 text-brand-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {count}
                    </span>
                  ) : null}
                </span>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand-600"
                  />
                ) : null}
              </button>
            );
          })}

          <span
            aria-disabled="true"
            className="relative flex shrink-0 cursor-not-allowed items-center gap-2 rounded-t-xl px-4 py-3 text-sm font-medium text-slate-400"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Safety review
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
              Soon
            </span>
          </span>
        </div>
      </div>

      <div>
        {activeTab === "overview" ? (
          <OverviewTab
            patient={patient}
            medications={medications}
            events={events}
            allergies={allergies}
            prescriptions={prescriptions}
            reload={load}
          />
        ) : null}
        {activeTab === "medications" ? (
          <MedicationsTab
            prescriptions={prescriptions}
            medications={medications}
          />
        ) : null}
        {activeTab === "timeline" ? (
          <TimelineTab
            patientId={patient.id}
            medications={medications}
            events={events}
            onChanged={load}
          />
        ) : null}
        {activeTab === "allergies" ? (
          <AllergiesTab
            patientId={patient.id}
            allergies={allergies}
            onChanged={load}
          />
        ) : null}
        {activeTab === "prescriptions" ? (
          <PrescriptionsTab
            patientId={patient.id}
            prescriptions={prescriptions}
            medications={medications}
            onChanged={load}
          />
        ) : null}
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <FileText className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-slate-500 sm:text-sm">
          Derived from recorded events; pharmacist verification required.
        </p>
      </div>
    </div>
  );
}

export const PatientProfileTabs = [Pill, Stethoscope];