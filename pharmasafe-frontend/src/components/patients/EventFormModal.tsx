import { Activity, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createMedicationEvent } from "../../api/medicationEvents";
import type { Medication, MedicationEvent } from "../../types";

interface EventFormModalProps {
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
  patientId: number;
  medications: Medication[];
}

type EventType = MedicationEvent["event_type"];

const EVENT_TYPES: { value: EventType; label: string }[] = [
  { value: "started", label: "Started" },
  { value: "stopped", label: "Stopped" },
  { value: "dose_changed", label: "Dose changed" },
  { value: "adverse_reaction", label: "Adverse reaction" },
];

interface FieldErrors {
  medicationId?: string;
  eventDate?: string;
}

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function EventFormModal({
  open,
  onClose,
  onChanged,
  patientId,
  medications,
}: EventFormModalProps) {
  const [medicationQuery, setMedicationQuery] = useState("");
  const [medicationId, setMedicationId] = useState<number | null>(null);
  const [medicationDropdownOpen, setMedicationDropdownOpen] = useState(false);
  const [eventType, setEventType] = useState<EventType>("started");
  const [eventDate, setEventDate] = useState(todayIso());
  const [dose, setDose] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const maxDate = todayIso();

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      (document.activeElement as HTMLElement | null) ?? null;

    setMedicationQuery("");
    setMedicationId(null);
    setMedicationDropdownOpen(false);
    setEventType("started");
    setEventDate(todayIso());
    setDose("");
    setNotes("");
    setErrors({});
    setApiError(null);
    setSaving(false);

    const focusHandle = window.setTimeout(() => {
      firstFieldRef.current?.focus();
    }, 0);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.clearTimeout(focusHandle);
      document.body.style.overflow = previousOverflow;
      previouslyFocusedRef.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!medicationDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setMedicationDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [medicationDropdownOpen]);

  const filteredMedications = useMemo(() => {
    const q = medicationQuery.trim().toLowerCase();
    const sorted = [...medications].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    if (!q) return sorted.slice(0, 50);
    return sorted
      .filter((m) => m.name.toLowerCase().includes(q))
      .slice(0, 50);
  }, [medications, medicationQuery]);

  if (!open) return null;

  const selectedMedication = medications.find((m) => m.id === medicationId);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (medicationId === null) {
      next.medicationId = "Please select a medication.";
    }
    if (!eventDate) {
      next.eventDate = "Please choose a date.";
    } else {
      const parsed = new Date(eventDate);
      if (Number.isNaN(parsed.getTime())) {
        next.eventDate = "Please enter a valid date.";
      } else {
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (parsed.getTime() > today.getTime()) {
          next.eventDate = "The date cannot be in the future.";
        }
      }
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApiError(null);

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || medicationId === null) {
      return;
    }

    setSaving(true);
    try {
      await createMedicationEvent({
        patient_id: patientId,
        medication_id: medicationId,
        event_type: eventType,
        event_date: eventDate,
        dose: dose.trim() ? dose.trim() : undefined,
        notes: notes.trim() ? notes.trim() : undefined,
      });
      onChanged();
      onClose();
    } catch {
      setApiError(
        "We could not save this event. Please check the details and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-4 py-6">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-form-title"
        className="relative z-10 w-full max-w-lg rounded-2xl border border-brand-100 bg-white p-6 shadow-soft"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <Activity className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="event-form-title"
              className="text-lg font-semibold text-slate-800"
            >
              Add medication event
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Recorded observations support pharmacist review.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-2 text-slate-500 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <label
              htmlFor="event-medication"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Medication
            </label>
            <div className="relative" ref={dropdownRef}>
              <input
                ref={firstFieldRef}
                id="event-medication"
                type="text"
                autoComplete="off"
                role="combobox"
                aria-expanded={medicationDropdownOpen}
                aria-controls="event-medication-listbox"
                aria-autocomplete="list"
                value={
                  selectedMedication && !medicationDropdownOpen
                    ? `${selectedMedication.name}${
                        selectedMedication.strength
                          ? ` ${selectedMedication.strength}`
                          : ""
                      }`
                    : medicationQuery
                }
                onChange={(e) => {
                  setMedicationQuery(e.target.value);
                  setMedicationId(null);
                  setMedicationDropdownOpen(true);
                }}
                onFocus={() => setMedicationDropdownOpen(true)}
                placeholder="Search medications"
                aria-invalid={errors.medicationId ? true : undefined}
                aria-describedby={
                  errors.medicationId
                    ? "event-medication-error"
                    : "event-medication-hint"
                }
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                  errors.medicationId ? "border-red-300" : "border-brand-200"
                }`}
              />

              {medicationDropdownOpen ? (
                <ul
                  id="event-medication-listbox"
                  role="listbox"
                  className="absolute z-20 mt-2 max-h-56 w-full overflow-y-auto rounded-2xl border border-brand-100 bg-white py-1 shadow-soft"
                >
                  {filteredMedications.length === 0 ? (
                    <li className="px-4 py-2.5 text-sm text-slate-500">
                      No medications match your search.
                    </li>
                  ) : (
                    filteredMedications.map((medication) => (
                      <li
                        key={medication.id}
                        role="option"
                        aria-selected={medication.id === medicationId}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setMedicationId(medication.id);
                            setMedicationQuery(medication.name);
                            setMedicationDropdownOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50"
                        >
                          <span className="min-w-0 truncate">
                            {medication.name}
                          </span>
                          {medication.strength ? (
                            <span className="shrink-0 text-xs text-slate-400">
                              {medication.strength}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
            {errors.medicationId ? (
              <p
                id="event-medication-error"
                className="mt-1 text-xs text-red-700"
              >
                {errors.medicationId}
              </p>
            ) : (
              <p
                id="event-medication-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Start typing to filter the catalog.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="event-type"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Event type
            </label>
            <select
              id="event-type"
              value={eventType}
              onChange={(e) => setEventType(e.target.value as EventType)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              {EVENT_TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="event-date"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Date
            </label>
            <input
              id="event-date"
              type="date"
              value={eventDate}
              max={maxDate}
              onChange={(e) => setEventDate(e.target.value)}
              aria-invalid={errors.eventDate ? true : undefined}
              aria-describedby={
                errors.eventDate ? "event-date-error" : undefined
              }
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                errors.eventDate ? "border-red-300" : "border-brand-200"
              }`}
            />
            {errors.eventDate ? (
              <p id="event-date-error" className="mt-1 text-xs text-red-700">
                {errors.eventDate}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="event-dose"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Dose
            </label>
            <input
              id="event-dose"
              type="text"
              value={dose}
              onChange={(e) => setDose(e.target.value)}
              placeholder="e.g. 10 mg"
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            />
            <p className="mt-1 text-xs text-slate-500">Optional.</p>
          </div>

          <div>
            <label
              htmlFor="event-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Notes
            </label>
            <textarea
              id="event-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Recorded observations for pharmacist review"
              className="w-full resize-y rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            />
            <p className="mt-1 text-xs text-slate-500">Optional.</p>
          </div>

          {apiError ? (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {apiError}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                />
              ) : null}
              Save event
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}