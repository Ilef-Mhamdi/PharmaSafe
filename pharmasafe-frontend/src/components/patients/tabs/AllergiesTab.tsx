import { AlertOctagon, Plus, ShieldCheck, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createAllergy } from "../../../api/allergies";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card, CardHeader } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import type { Allergy } from "../../../types";

interface AllergiesTabProps {
  patientId: number;
  allergies: Allergy[];
  onChanged: () => void;
}

type Severity = Allergy["severity"];

const SEVERITY_OPTIONS: { value: Severity; label: string }[] = [
  { value: "mild", label: "Mild" },
  { value: "moderate", label: "Moderate" },
  { value: "severe", label: "Severe" },
  { value: "unknown", label: "Unknown" },
];

const severityTone: Record<Severity, BadgeTone> = {
  severe: "danger",
  moderate: "warning",
  mild: "success",
  unknown: "neutral",
};

const severityOrder: Record<Severity, number> = {
  severe: 0,
  moderate: 1,
  mild: 2,
  unknown: 3,
};

const severityBorder: Record<Severity, string> = {
  severe: "border-l-4 border-l-red-400",
  moderate: "border-l-4 border-l-amber-400",
  mild: "border-l-4 border-l-brand-400",
  unknown: "border-l-4 border-l-slate-300",
};

function formatDate(value: string | null | undefined): string {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function AllergiesTab({
  patientId,
  allergies,
  onChanged,
}: AllergiesTabProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [substance, setSubstance] = useState("");
  const [reaction, setReaction] = useState("");
  const [severity, setSeverity] = useState<Severity>("unknown");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const sorted = [...allergies].sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity]
  );

  const resetForm = () => {
    setSubstance("");
    setReaction("");
    setSeverity("unknown");
    setFieldError(null);
    setApiError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldError(null);
    setApiError(null);

    if (!substance.trim()) {
      setFieldError("Please enter the substance.");
      return;
    }

    setSaving(true);
    try {
      await createAllergy({
        patient_id: patientId,
        substance: substance.trim(),
        reaction_description: reaction.trim() ? reaction.trim() : undefined,
        severity,
      });
      resetForm();
      setFormOpen(false);
      onChanged();
    } catch {
      setApiError(
        "We could not save this allergy. Please check the details and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-center justify-between gap-3">
          <CardHeader
            title="Allergies"
            subtitle={`${allergies.length} ${
              allergies.length === 1 ? "allergy" : "allergies"
            } recorded`}
            icon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          >
            <Badge tone={allergies.length > 0 ? "warning" : "neutral"}>
              {allergies.length}
            </Badge>
          </CardHeader>
          <Button
            variant={formOpen ? "secondary" : "primary"}
            onClick={() => {
              if (formOpen) {
                resetForm();
              }
              setFormOpen((v) => !v);
            }}
            aria-expanded={formOpen}
          >
            {formOpen ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add allergy
              </>
            )}
          </Button>
        </div>

        {formOpen ? (
          <form
            className="mt-2 space-y-4 rounded-2xl border border-brand-100 bg-brand-50/40 p-4"
            onSubmit={handleSubmit}
            noValidate
          >
            <div>
              <label
                htmlFor="allergy-substance"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Substance
              </label>
              <input
                id="allergy-substance"
                type="text"
                value={substance}
                onChange={(e) => setSubstance(e.target.value)}
                placeholder="e.g. Penicillin"
                aria-invalid={fieldError ? true : undefined}
                aria-describedby={
                  fieldError ? "allergy-substance-error" : undefined
                }
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                  fieldError ? "border-red-300" : "border-brand-200"
                }`}
              />
              {fieldError ? (
                <p
                  id="allergy-substance-error"
                  className="mt-1 text-xs text-red-700"
                >
                  {fieldError}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="allergy-reaction"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Reaction description
              </label>
              <textarea
                id="allergy-reaction"
                rows={3}
                value={reaction}
                onChange={(e) => setReaction(e.target.value)}
                placeholder="Observed reaction as reported"
                className="w-full resize-y rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              />
              <p className="mt-1 text-xs text-slate-500">Optional.</p>
            </div>

            <fieldset>
              <legend className="mb-1.5 block text-sm font-medium text-slate-700">
                Severity
              </legend>
              <div
                role="radiogroup"
                aria-label="Severity"
                className="inline-flex flex-wrap gap-1 rounded-xl border border-brand-200 bg-white p-1"
              >
                {SEVERITY_OPTIONS.map((option) => {
                  const active = severity === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSeverity(option.value)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                        active
                          ? "bg-brand-600 text-white"
                          : "text-slate-600 hover:bg-brand-50 hover:text-brand-700"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {apiError ? (
              <p
                role="alert"
                className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {apiError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" loading={saving}>\n                Save allergy
              </Button>
            </div>
          </form>
        ) : null}
      </Card>

      {sorted.length === 0 ? (
        <Card>
          <EmptyState
            title="No known allergies recorded"
            description="Allergy information will appear here once it is recorded."
          />
          <p className="mt-2 text-center text-xs text-slate-500">
            Absence of records does not mean absence of allergies; confirm with
            the patient.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {sorted.map((allergy) => (
              <article
                key={allergy.id}
                className={`rounded-2xl border border-brand-100 bg-white p-4 shadow-soft ${severityBorder[allergy.severity]}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800">
                    {allergy.substance}
                  </h3>
                  <Badge
                    tone={severityTone[allergy.severity]}
                    icon={
                      allergy.severity === "severe" ? (
                        <AlertOctagon
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      ) : undefined
                    }
                  >
                    {allergy.severity}
                  </Badge>
                </div>

                {allergy.reaction_description ? (
                  <p className="mt-2 text-xs text-slate-600">
                    {allergy.reaction_description}
                  </p>
                ) : null}

                <p className="mt-3 border-t border-brand-100 pt-2 text-xs text-slate-400">
                  Source: {allergy.source ?? "not recorded"} · Recorded{" "}
                  {formatDate(allergy.id ? undefined : undefined)}
                </p>
              </article>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Absence of records does not mean absence of allergies; confirm with
            the patient.
          </p>
        </>
      )}
    </div>
  );
}