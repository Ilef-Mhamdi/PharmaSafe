import { UserPlus, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPatient } from "../../api/patients";
import type { Patient } from "../../types";

interface PatientFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (patient: Patient) => void;
}

type SexValue = "" | "F" | "M" | "other";

interface FieldErrors {
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string;
}

const SEX_OPTIONS: { value: SexValue; label: string }[] = [
  { value: "F", label: "Female" },
  { value: "M", label: "Male" },
  { value: "other", label: "Other" },
  { value: "", label: "Not specified" },
];

function todayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function PatientFormModal({
  open,
  onClose,
  onSaved,
}: PatientFormModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [sex, setSex] = useState<SexValue>("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const maxDate = todayIso();

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      (document.activeElement as HTMLElement | null) ?? null;

    setFirstName("");
    setLastName("");
    setDateOfBirth("");
    setSex("");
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

  if (!open) return null;

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!firstName.trim()) {
      next.firstName = "First name is required.";
    }
    if (!lastName.trim()) {
      next.lastName = "Last name is required.";
    }
    if (dateOfBirth) {
      const parsed = new Date(dateOfBirth);
      if (Number.isNaN(parsed.getTime())) {
        next.dateOfBirth = "Please enter a valid date.";
      } else {
        const today = new Date();
        today.setHours(23, 59, 59, 999);
        if (parsed.getTime() > today.getTime()) {
          next.dateOfBirth = "Date of birth cannot be in the future.";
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
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSaving(true);
    try {
      const created = await createPatient({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        date_of_birth: dateOfBirth ? dateOfBirth : null,
        sex: sex ? sex : null,
      });
      onSaved(created);
      onClose();
    } catch {
      setApiError(
        "We could not save this patient. Please check the details and try again."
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
        aria-labelledby="patient-form-title"
        className="relative z-10 w-full max-w-lg rounded-2xl border border-brand-100 bg-white p-6 shadow-soft"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="patient-form-title"
              className="text-lg font-semibold text-slate-800"
            >
              New patient
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Use synthetic or anonymized data only during development.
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
              htmlFor="patient-first-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              First name
            </label>
            <input
              ref={firstFieldRef}
              id="patient-first-name"
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Jane"
              aria-invalid={errors.firstName ? true : undefined}
              aria-describedby={
                errors.firstName ? "patient-first-name-error" : undefined
              }
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                errors.firstName ? "border-red-300" : "border-brand-200"
              }`}
            />
            {errors.firstName ? (
              <p
                id="patient-first-name-error"
                className="mt-1 text-xs text-red-700"
              >
                {errors.firstName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="patient-last-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Last name
            </label>
            <input
              id="patient-last-name"
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Doe"
              aria-invalid={errors.lastName ? true : undefined}
              aria-describedby={
                errors.lastName ? "patient-last-name-error" : undefined
              }
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                errors.lastName ? "border-red-300" : "border-brand-200"
              }`}
            />
            {errors.lastName ? (
              <p
                id="patient-last-name-error"
                className="mt-1 text-xs text-red-700"
              >
                {errors.lastName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="patient-date-of-birth"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Date of birth
            </label>
            <input
              id="patient-date-of-birth"
              type="date"
              value={dateOfBirth}
              max={maxDate}
              onChange={(e) => setDateOfBirth(e.target.value)}
              aria-invalid={errors.dateOfBirth ? true : undefined}
              aria-describedby={
                errors.dateOfBirth
                  ? "patient-date-of-birth-error"
                  : "patient-date-of-birth-hint"
              }
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                errors.dateOfBirth ? "border-red-300" : "border-brand-200"
              }`}
            />
            {errors.dateOfBirth ? (
              <p
                id="patient-date-of-birth-error"
                className="mt-1 text-xs text-red-700"
              >
                {errors.dateOfBirth}
              </p>
            ) : (
              <p
                id="patient-date-of-birth-hint"
                className="mt-1 text-xs text-slate-500"
              >
                Optional. Cannot be a future date.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="patient-sex"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Sex
            </label>
            <select
              id="patient-sex"
              value={sex}
              onChange={(e) => setSex(e.target.value as SexValue)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              {SEX_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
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
              Save patient
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}