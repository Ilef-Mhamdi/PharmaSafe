import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  FileText,
  FlaskConical,
  Pill,
  Plus,
  ShieldCheck,
  Stethoscope,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../../api/client";
import { listPatients } from "../../api/patients";
import { listMedications } from "../../api/medications";
import { PatientFormModal } from "../../components/patients/PatientFormModal";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { Skeleton, SkeletonCard } from "../../components/ui/Skeleton";
import type {
  Medication,
  MedicationEvent,
  Patient,
  Prescription,
} from "../../types";

type LoadState = "loading" | "ready" | "error";

interface StatCard {
  label: string;
  value: number;
  icon: typeof Users;
  accent: "brand" | "amber" | "sky" | "slate";
}

const accentStyles: Record<StatCard["accent"], string> = {
  brand: "bg-brand-100 text-brand-700",
  amber: "bg-amber-50 text-amber-700",
  sky: "bg-sky-50 text-sky-700",
  slate: "bg-slate-100 text-slate-600",
};

const eventIconMap = {
  started: { icon: TrendingUp, tone: "bg-brand-100 text-brand-700" },
  stopped: { icon: AlertTriangle, tone: "bg-slate-100 text-slate-600" },
  dose_changed: { icon: Activity, tone: "bg-sky-50 text-sky-700" },
  adverse_reaction: { icon: AlertTriangle, tone: "bg-red-50 text-red-700" },
} as const;

const eventVerbMap: Record<MedicationEvent["event_type"], string> = {
  started: "started",
  stopped: "stopped",
  dose_changed: "dose changed",
  adverse_reaction: "adverse reaction reported",
};

function getGreeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatLongDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function formatRelativeDate(iso: string): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return "Date not recorded";

  const now = new Date();
  const diffMs = now.getTime() - target.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 30) return `${diffDays} days ago`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return "1 month ago";
  if (diffMonths < 12) return `${diffMonths} months ago`;

  const diffYears = Math.floor(diffMonths / 12);
  return diffYears === 1 ? "1 year ago" : `${diffYears} years ago`;
}

function isWithinLastDays(iso: string, days: number): boolean {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return false;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return target >= cutoff;
}

export function DashboardPage() {
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [events, setEvents] = useState<MedicationEvent[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const [
        patientsData,
        medicationsData,
        prescriptionsResponse,
        eventsResponse,
      ] = await Promise.all([
        listPatients({ limit: 200 }),
        listMedications({ limit: 500 }),
        apiClient.get<Prescription[]>("/prescriptions/"),
        apiClient.get<MedicationEvent[]>("/medication-events/"),
      ]);

      setPatients(patientsData);
      setMedications(medicationsData);
      setPrescriptions(prescriptionsResponse.data);
      setEvents(eventsResponse.data);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patientNameById = useMemo(() => {
    const map = new Map<number, string>();
    patients.forEach((p) => {
      map.set(p.id, `${p.first_name} ${p.last_name}`);
    });
    return map;
  }, [patients]);

  const medicationNameById = useMemo(() => {
    const map = new Map<number, string>();
    medications.forEach((m) => {
      map.set(m.id, m.name);
    });
    return map;
  }, [medications]);

  const draftPrescriptions = useMemo(
    () => prescriptions.filter((p) => p.status === "draft"),
    [prescriptions]
  );

  const recentEventsCount = useMemo(
    () => events.filter((e) => isWithinLastDays(e.event_date, 30)).length,
    [events]
  );

  const recentActivity = useMemo(() => {
    return [...events]
      .sort(
        (a, b) =>
          new Date(b.event_date).getTime() - new Date(a.event_date).getTime()
      )
      .slice(0, 8);
  }, [events]);

  const greeting = useMemo(() => getGreeting(new Date().getHours()), []);
  const today = useMemo(() => formatLongDate(new Date()), []);

  const statCards: StatCard[] = [
    { label: "Patients", value: patients.length, icon: Users, accent: "brand" },
    {
      label: "Prescriptions awaiting review",
      value: draftPrescriptions.length,
      icon: ClipboardList,
      accent: "amber",
    },
    {
      label: "Medication events in the last 30 days",
      value: recentEventsCount,
      icon: Activity,
      accent: "sky",
    },
    {
      label: "Medications in catalog",
      value: medications.length,
      icon: Pill,
      accent: "slate",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-brand-800 sm:text-2xl">
            {greeting}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{today}</p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New patient
        </Button>
      </div>

      {state === "loading" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <SkeletonCard />
            </div>
            <SkeletonCard />
          </div>
        </div>
      ) : state === "error" ? (
        <Card>
          <ErrorState onRetry={() => void load()} />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card key={stat.label} className="flex items-center gap-4">
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${accentStyles[stat.accent]}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-2xl font-bold text-slate-800">
                      {stat.value}
                    </p>
                    <p className="text-xs text-slate-500">{stat.label}</p>
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <ClipboardList className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="text-base font-semibold text-slate-800">
                    Prescriptions awaiting review
                  </h2>
                </div>
                <span className="text-xs text-slate-500">
                  {draftPrescriptions.length} item
                  {draftPrescriptions.length === 1 ? "" : "s"}
                </span>
              </div>

              {draftPrescriptions.length === 0 ? (
                <EmptyState
                  title="Nothing waiting for review"
                  description="Draft prescriptions will appear here once they are recorded."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                        <th scope="col" className="py-2.5 pr-3 font-medium">
                          Patient
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-medium">
                          Issued
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-medium">
                          Prescriber
                        </th>
                        <th scope="col" className="py-2.5 pr-3 font-medium">
                          Items
                        </th>
                        <th scope="col" className="py-2.5 font-medium">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-100">
                      {draftPrescriptions.map((prescription) => (
                        <tr key={prescription.id}>
                          <td className="py-3 pr-3 font-medium text-slate-800">
                            {patientNameById.get(prescription.patient_id) ??
                              `Patient #${prescription.patient_id}`}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {prescription.issued_date ?? "Not recorded"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {prescription.prescriber_name ?? "Not recorded"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {prescription.items?.length ?? 0}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/patients/${prescription.patient_id}?tab=prescriptions`
                                )
                              }
                              className="rounded-xl px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card>
              <div className="mb-4 flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <Activity className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="text-base font-semibold text-slate-800">
                  Recent activity
                </h2>
              </div>

              {recentActivity.length === 0 ? (
                <EmptyState
                  title="No recent activity"
                  description="Medication events will be listed here as they are recorded."
                />
              ) : (
                <ul className="space-y-3">
                  {recentActivity.map((event) => {
                    const config = eventIconMap[event.event_type];
                    const Icon = config.icon;
                    return (
                      <li key={event.id} className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${config.tone}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm text-slate-800">
                            <span className="font-medium">
                              {medicationNameById.get(event.medication_id) ??
                                `Medication #${event.medication_id}`}
                            </span>{" "}
                            {eventVerbMap[event.event_type]} for{" "}
                            <span className="font-medium">
                              {patientNameById.get(event.patient_id) ??
                                `Patient #${event.patient_id}`}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatRelativeDate(event.event_date)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <h2 className="mb-4 text-base font-semibold text-slate-800">
              Quick actions
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="group flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-left transition-colors hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700">
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">
                    New patient
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Add a record to begin a review
                  </span>
                </span>
                <ArrowRight
                  className="ml-auto h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => navigate("/medications")}
                className="group flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-left transition-colors hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700">
                  <FlaskConical className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">
                    Browse medications
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Search the medication catalog
                  </span>
                </span>
                <ArrowRight
                  className="ml-auto h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => navigate("/patients")}
                className="group flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-left transition-colors hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">
                    Open patients list
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Review patients and their history
                  </span>
                </span>
                <ArrowRight
                  className="ml-auto h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </Card>

          <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs text-slate-500 sm:text-sm">
              Flags shown here are information for pharmacist review, not
              clinical conclusions.
            </p>
          </div>
        </>
      )}

      <PatientFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          void load();
        }}
      />
    </div>
  );
}

export const DashboardPageSkeleton = () => (
  <div className="space-y-4">
    <Skeleton className="h-8 w-64" />
    <Skeleton className="h-4 w-48" />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <SkeletonCard />
      </div>
      <SkeletonCard />
    </div>
    <Card>
      <div className="flex items-center gap-3">
        <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
        <Skeleton className="h-4 w-40" />
      </div>
    </Card>
  </div>
);