import { Activity, AlertTriangle, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { EventFormModal } from "../../../components/patients/EventFormModal";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import type { Medication, MedicationEvent } from "../../../types";

interface TimelineTabProps {
  patientId: number;
  events: MedicationEvent[];
  medications: Medication[];
  onChanged: () => void;
}

type EventType = MedicationEvent["event_type"];

const TYPE_OPTIONS: { value: EventType; label: string }[] = [
  { value: "started", label: "Started" },
  { value: "stopped", label: "Stopped" },
  { value: "dose_changed", label: "Dose changed" },
  { value: "adverse_reaction", label: "Adverse reaction" },
];

const typeTone: Record<EventType, BadgeTone> = {
  started: "success",
  stopped: "neutral",
  dose_changed: "info",
  adverse_reaction: "danger",
};

const dotColor: Record<EventType, string> = {
  started: "bg-brand-500",
  stopped: "bg-slate-400",
  dose_changed: "bg-sky-500",
  adverse_reaction: "bg-red-500",
};

const typeLabel: Record<EventType, string> = {
  started: "Started",
  stopped: "Stopped",
  dose_changed: "Dose changed",
  adverse_reaction: "Reported reaction",
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatMonthHeading(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not recorded";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
  });
}

interface TimelineGroup {
  key: string;
  heading: string;
  events: MedicationEvent[];
}

export function TimelineTab({
  patientId,
  events,
  medications,
  onChanged,
}: TimelineTabProps) {
  const [medicationFilter, setMedicationFilter] = useState<string>("all");
  const [activeTypes, setActiveTypes] = useState<EventType[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const handle = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(handle);
  }, []);

  const medicationById = useMemo(() => {
    const map = new Map<number, Medication>();
    medications.forEach((m) => map.set(m.id, m));
    return map;
  }, [medications]);

  const usedMedicationIds = useMemo(() => {
    const set = new Set<number>();
    events.forEach((event) => set.add(event.medication_id));
    return set;
  }, [events]);

  const medicationOptions = useMemo(() => {
    return medications
      .filter((m) => usedMedicationIds.has(m.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [medications, usedMedicationIds]);

  const filtered = useMemo(() => {
    return [...events]
      .filter((event) => {
        if (
          medicationFilter !== "all" &&
          event.medication_id !== Number(medicationFilter)
        ) {
          return false;
        }
        if (activeTypes.length > 0 && !activeTypes.includes(event.event_type)) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.event_date).getTime() - new Date(a.event_date).getTime()
      );
  }, [events, medicationFilter, activeTypes]);

  const grouped = useMemo<TimelineGroup[]>(() => {
    const map = new Map<string, TimelineGroup>();
    filtered.forEach((event) => {
      const date = new Date(event.event_date);
      const key = Number.isNaN(date.getTime())
        ? "unknown"
        : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const existing = map.get(key);
      if (existing) {
        existing.events.push(event);
      } else {
        map.set(key, {
          key,
          heading: formatMonthHeading(event.event_date),
          events: [event],
        });
      }
    });
    return Array.from(map.values());
  }, [filtered]);

  const toggleType = (type: EventType) => {
    setActiveTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const hasAnyEvents = events.length > 0;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="sm:w-64">
              <label
                htmlFor="timeline-medication-filter"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Medication
              </label>
              <select
                id="timeline-medication-filter"
                value={medicationFilter}
                onChange={(e) => setMedicationFilter(e.target.value)}
                className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <option value="all">All medications</option>
                {medicationOptions.map((medication) => (
                  <option key={medication.id} value={String(medication.id)}>
                    {medication.name}
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-slate-700">
                Event type
              </legend>
              <div className="flex flex-wrap gap-2">
                {TYPE_OPTIONS.map((option) => {
                  const active = activeTypes.includes(option.value);
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleType(option.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                        active
                          ? "bg-brand-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>

          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add event
          </Button>
        </div>
      </Card>

      {!hasAnyEvents ? (
        <Card>
          <EmptyState
            title="No events recorded"
            description="Medication events for this patient will appear on the timeline once recorded."
            action={
              <Button onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add event
              </Button>
            }
          />
        </Card>
      ) : grouped.length === 0 ? (
        <Card>
          <EmptyState
            title="No events match the current filters"
            description="Adjust the medication or event type filters to see more."
          />
        </Card>
      ) : (
        <div
          className={`relative transition-opacity duration-500 ${
            mounted ? "opacity-100" : "opacity-0"
          }`}
        >
          <span
            aria-hidden="true"
            className="absolute left-3 top-2 bottom-2 w-px bg-brand-200 md:left-1/2 md:-translate-x-1/2"
          />

          <div className="space-y-8">
            {grouped.map((group) => (
              <section key={group.key}>
                <h2 className="sticky top-0 z-10 mb-4 inline-flex rounded-full border border-brand-100 bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-700 shadow-soft md:ml-[calc(50%+2rem)]">
                  {group.heading}
                </h2>

                <ol className="space-y-5">
                  {group.events.map((event, index) => {
                    const medication = medicationById.get(event.medication_id);
                    const tone = typeTone[event.event_type];
                    const isAdverse = event.event_type === "adverse_reaction";
                    const alignRight = index % 2 === 1;

                    return (
                      <li
                        key={event.id}
                        className="relative pl-10 md:grid md:grid-cols-2 md:gap-10 md:pl-0"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute left-3 top-4 h-3 w-3 -translate-x-1/2 rounded-full ring-4 ring-white md:left-1/2 ${
                            dotColor[event.event_type]
                          }`}
                        />

                        <div
                          className={
                            alignRight
                              ? "md:col-start-2"
                              : "md:col-start-1 md:row-start-1"
                          }
                        >
                          <article className="rounded-2xl border border-brand-100 bg-white p-4 shadow-soft">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-800">
                                {medication?.name ??
                                  `Medication #${event.medication_id}`}
                              </p>
                              <Badge
                                tone={tone}
                                icon={
                                  isAdverse ? (
                                    <AlertTriangle
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  ) : undefined
                                }
                              >
                                {typeLabel[event.event_type]}
                              </Badge>
                            </div>

                            <p className="mt-1 text-xs text-slate-500">
                              {formatDate(event.event_date)}
                              {event.dose ? ` · ${event.dose}` : ""}
                            </p>

                            {event.notes ? (
                              <p className="mt-2 text-xs text-slate-600">
                                {event.notes}
                              </p>
                            ) : null}

                            {isAdverse ? (
                              <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
                                Recorded observation, not a confirmed causal
                                relationship.
                              </p>
                            ) : null}

                            <p className="mt-3 border-t border-brand-100 pt-2 text-xs text-slate-400">
                              Source: {event.source ?? "not recorded"}
                              {event.confidence !== null &&
                              event.confidence !== undefined
                                ? ` · ${Math.round(event.confidence * 100)}% confidence`
                                : ""}
                            </p>
                          </article>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <Activity className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-slate-500 sm:text-sm">
          Timeline entries reflect recorded events. Pharmacist verification
          required before clinical conclusions.
        </p>
      </div>

      <EventFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onChanged={onChanged}
        patientId={patientId}
        medications={medications}
      />
    </div>
  );
}