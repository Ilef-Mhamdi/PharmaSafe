import { Pill, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createMedication } from "../../api/medications";
import type { Medication } from "../../types";

interface MedicationFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (medication: Medication) => void;
}

const FORM_OPTIONS = [
  "tablet",
  "capsule",
  "syrup",
  "injection",
  "cream",
  "other",
] as const;

interface FieldErrors {
  name?: string;
}

export function MedicationFormModal({
  open,
  onClose,
  onSaved,
}: MedicationFormModalProps) {
  const [name, setName] = useState("");
  const [strength, setStrength] = useState("");
  const [form, setForm] = useState<string>("tablet");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previouslyFocusedRef.current =
      (document.activeElement as HTMLElement | null) ?? null;

    setName("");
    setStrength("");
    setForm("tablet");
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApiError(null);

    const nextErrors: FieldErrors = {};
    if (!name.trim()) {
      nextErrors.name = "Medication name is required.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setSaving(true);
    try {
      const created = await createMedication({
        name: name.trim(),
        strength: strength.trim() || undefined,
        form: form || undefined,
        source: "manual_entry",
      });
      onSaved(created);
      onClose();
    } catch {
      setApiError(
        "We could not save this medication. Please check the details and try again."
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
        aria-labelledby="medication-form-title"
        className="relative z-10 w-full max-w-lg rounded-2xl border border-brand-100 bg-white p-6 shadow-soft"
      >
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <Pill className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2
              id="medication-form-title"
              className="text-lg font-semibold text-slate-800"
            >
              Add medication
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Entries are added to the local catalog. Normalization happens
              later.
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
              htmlFor="medication-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Name
            </label>
            <input
              ref={firstFieldRef}
              id="medication-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amoxicillin"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={
                errors.name ? "medication-name-error" : undefined
              }
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                errors.name ? "border-red-300" : "border-brand-200"
              }`}
            />
            {errors.name ? (
              <p
                id="medication-name-error"
                className="mt-1 text-xs text-red-700"
              >
                {errors.name}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="medication-strength"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Strength
            </label>
            <input
              id="medication-strength"
              type="text"
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
              placeholder='e.g. "500 mg"'
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            />
            <p className="mt-1 text-xs text-slate-500">Optional.</p>
          </div>

          <div>
            <label
              htmlFor="medication-form"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Form
            </label>
            <select
              id="medication-form"
              value={form}
              onChange={(e) => setForm(e.target.value)}
              className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm capitalize text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              {FORM_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </option>
              ))}
            </select>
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
              Save medication
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}