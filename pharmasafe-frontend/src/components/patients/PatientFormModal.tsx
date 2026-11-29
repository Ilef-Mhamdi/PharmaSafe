// src/components/patients/PatientFormModal.tsx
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

/** Shared input chrome — matches the Login/Register fields. */
function inputClass(hasError: boolean) {
  return `w-full rounded-xl border-2 bg-white/90 px-3.5 py-2.5 text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 ${
    hasError
      ? "border-red-300"
      : "border-matcha-200 focus:border-matcha-400"
  }`;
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
      {/* Backdrop — deep green veil, not slate-black */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-matcha-950/50 backdrop-blur-sm"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="patient-form-title"
        className="relative z-10 w-full max-w-lg rounded-[1.75rem] border border-matcha-200 bg-matcha-50 p-6 shadow-leaf font-sans text-matcha-950"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-matcha-200 text-matcha-800">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="patient-form-title"
              className="font-display text-lg font-black tracking-tight text-matcha-950"
            >
              New patient
            </h2>
            <p className="mt-0.5 text-xs text-matcha-800/70">
              Use synthetic or anonymized data only during development.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-xl p-2 text-matcha-700 transition-colors hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          <div>
            <label
              htmlFor="patient-first-name"
              className="mb-1.5 block text-xs font-bold text-matcha-900"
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
              className={inputClass(Boolean(errors.firstName))}
            />
            {errors.firstName ? (
              <p
                id="patient-first-name-error"
                className="mt-1 text-[11px] font-semibold text-red-700"
              >
                {errors.firstName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="patient-last-name"
              className="mb-1.5 block text-xs font-bold text-matcha-900"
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
              className={inputClass(Boolean(errors.lastName))}
            />
            {errors.lastName ? (
              <p
                id="patient-last-name-error"
                className="mt-1 text-[11px] font-semibold text-red-700"
              >
                {errors.lastName}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="patient-date-of-birth"
              className="mb-1.5 block text-xs font-bold text-matcha-900"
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
              className={inputClass(Boolean(errors.dateOfBirth))}
            />
            {errors.dateOfBirth ? (
              <p
                id="patient-date-of-birth-error"
                className="mt-1 text-[11px] font-semibold text-red-700"
              >
                {errors.dateOfBirth}
              </p>
            ) : (
              <p
                id="patient-date-of-birth-hint"
                className="mt-1 text-xs text-matcha-800/70"
              >
                Optional. Cannot be a future date.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="patient-sex"
              className="mb-1.5 block text-xs font-bold text-matcha-900"
            >
              Sex
            </label>
            <select
              id="patient-sex"
              value={sex}
              onChange={(e) => setSex(e.target.value as SexValue)}
              className={inputClass(false)}
            >
              {SEX_OPTIONS.map((option) => (
                <option key={option.label} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-matcha-800/70">Optional.</p>
          </div>

          {apiError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700"
            >
              {apiError}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-matcha-300 bg-matcha-50 px-4 py-2.5 text-sm font-bold text-matcha-800 transition-all hover:bg-matcha-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="group inline-flex items-center justify-center gap-2 rounded-2xl bg-matcha-700 px-5 py-2.5 text-sm font-extrabold text-matcha-50 shadow-leaf transition-all hover:-translate-y-0.5 hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {saving ? (
                <span
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin rounded-full border-2 border-matcha-50 border-t-transparent"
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