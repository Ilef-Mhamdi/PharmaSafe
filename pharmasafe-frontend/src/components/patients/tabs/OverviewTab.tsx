import { Activity, AlertTriangle, Pill, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";
import { Card, CardHeader } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import type {
  Allergy,
  Medication,
  MedicationEvent,
  Patient,
  Prescription,
} from "../../../types";

interface OverviewTabProps {
  patient: Patient;
  medications: Medication[];
  events: MedicationEvent[];
  allergies: Allergy[];
  prescriptions: Prescription[];
  reload: () => Promise<void>;
}

const severityTone: Record<Allergy["severity"], BadgeTone> = {
  severe: "danger",
  moderate: "warning",
  mild: "success",
  unknown: "neutral",
};

const severityOrder: Record<Allergy["severity"], number> = {
  severe: 0,
  moderate: 1,
  mild: 2,
  unknown: 3,
};

const eventDotColor: Record<MedicationEvent["event_type"], string> = {
  started: "bg-brand-500",
  stopped: "bg-slate-400",
  dose_changed: "bg-sky-500",
  adverse_reaction: "bg-red-500",
};

const eventLabel: Record<MedicationEvent["event_type"], string> = {
  started: "started",
  stopped: "stopped",
  dose_changed: "dose changed",
  adverse_reaction: "adverse reaction reported",
};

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

interface CurrentMedication {
  medication: Medication;
  event: MedicationEvent;
}

export function OverviewTab({ patient, medications, events, allergies }: OverviewTabProps) {
  const medicationNameById = useMemo(() => {
    const map = new Map<number, Medication>();
    medications.forEach((m) => map.set(m.id, m));
    return map;
  }, [medications]);

  const currentMedications = useMemo<CurrentMedication[]>(() => {
    const latestByMedication = new Map<number, MedicationEvent>();
    events.forEach((event) => {
      const existing = latestByMedication.get(event.medication_id);
      if (
        !existing ||
        new Date(event.event_date).getTime() >
          new Date(existing.event_date).getTime()
      ) {
        latestByMedication.set(event.medication_id, event);
      }
    });

    const result: CurrentMedication[] = [];
    latestByMedication.forEach((event, medicationId) => {
      if (event.event_type === "started" || event.event_type === "dose_changed") {
        const medication = medicationNameById.get(medicationId);
        if (medication) {
          result.push({ medication, event });
        }
      }
    });

    return result.sort((a, b) =>
      a.medication.name.localeCompare(b.medication.name)
    );
  }, [events, medicationNameById]);

  const sortedAllergies = useMemo(() => {
    return [...allergies].sort(
      (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
    );
  }, [allergies]);

  const latestEvents = useMemo(() => {
    return [...events]
      .sort(
        (a, b) =>
          new Date(b.event_date).getTime() - new Date(a.event_date).getTime()
      )
      .slice(0, 5);
  }, [events]);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Current medications"
            subtitle="Most recent event is started or dose changed"
            icon={<Pill className="h-4 w-4" aria-hidden="true" />}
          >
            <span className="rounded-full bg-brand-100 px-2 py-1 text-xs font-medium text-brand-700">
              {currentMedications.length}
            </span>
          </CardHeader>
          {currentMedications.length === 0 ? (
            <EmptyState
              title="No current medications"
              description="No active medication events are recorded for this patient."
            />
          ) : (
            <ul className="space-y-3">
              {currentMedications.map(({ medication, event }) => (
                <li
                  key={medication.id}
                  className="rounded-xl border border-brand-100 bg-brand-50/40 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">
                        {medication.name}
                        {medication.strength ? (
                          <span className="ml-1.5 font-normal text-slate-500">
                            {medication.strength}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {event.dose ? `Dose ${event.dose} · ` : ""}
                        since {formatDate(event.event_date)}
                      </p>
                    </div>
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Allergies"
            subtitle={
              allergies.length > 0
                ? `${allergies.length} recorded`
                : "None recorded"
            }
            icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          >
            <Badge tone={allergies.length > 0 ? "danger" : "neutral"}>
              {allergies.length}
            </Badge>
          </CardHeader>
          {sortedAllergies.length === 0 ? (
            <EmptyState
              title="No allergies recorded"
              description="Allergy information will appear here once it is recorded."
            />
          ) : (
            <ul className="space-y-2.5">
              {sortedAllergies.map((allergy) => (
                <li
                  key={allergy.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-brand-100 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">
                      {allergy.substance}
                    </p>
                    {allergy.reaction_description ? (
                      <p className="mt-0.5 text-xs text-slate-500">
                        {allergy.reaction_description}
                      </p>
                    ) : null}
                  </div>
                  <Badge tone={severityTone[allergy.severity]}>
                    {allergy.severity}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Latest events"
            subtitle={`Most recent ${latestEvents.length} record${
              latestEvents.length === 1 ? "" : "s"
            }`}
            icon={<Activity className="h-4 w-4" aria-hidden="true" />}
          >
            <Badge tone="info">{latestEvents.length}</Badge>
          </CardHeader>
          {latestEvents.length === 0 ? (
            <EmptyState
              title="No events recorded"
              description="Medication events will appear here as they are logged."
            />
          ) : (
            <ul className="space-y-3">
              {latestEvents.map((event) => (
                <li key={event.id} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      eventDotColor[event.event_type]
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800">
                      <span className="font-medium">
                        {medicationNameById.get(event.medication_id)?.name ??
                          `Medication #${event.medication_id}`}
                      </span>{" "}
                      {eventLabel[event.event_type]}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(event.event_date)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <Pill className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-slate-500 sm:text-sm">
          Derived from recorded events; pharmacist verification required.
        </p>
      </div>

      <p className="text-xs text-slate-400">
        Patient reference: #{patient.id}.{" "}
        <Link
          to={`/patients/${patient.id}?tab=prescriptions`}
          className="font-medium text-brand-700 hover:text-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
        >
          View prescriptions
        </Link>
      </p>
    </div>
  );
}