import { useCallback, useEffect, useState } from "react";
import { getMedicationLabels, type MedicationLabels } from "../../api/drugLabels";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";

const BOXED_WARNING = "34066-1";

interface Props {
  medicationId: number;
  medicationName: string;
  onClose: () => void;
}

export function DrugLabelPanel({ medicationId, medicationName, onClose }: Props) {
  const [data, setData] = useState<MedicationLabels | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await getMedicationLabels(medicationId));
    } catch {
      setFailed(true);
    }
  }, [medicationId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Official label (DailyMed)"
        className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Official label (DailyMed)</h2>
            <p className="text-sm text-slate-500">{medicationName}</p>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>

        {failed ? (
          <ErrorState onRetry={() => void load()} />
        ) : !data ? (
          <div className="mt-6 space-y-3">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
        ) : (
          <>
            <p className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-3 text-xs text-sky-700">
              {data.disclaimer}
            </p>
            {data.is_combination ? (
              <p className="mt-2 text-xs text-amber-700">
                Combination product: each label below is for a single ingredient, not for this combination.
              </p>
            ) : null}

            {data.ingredients.map((ingredient) => (
              <section key={`${ingredient.drug_id}-${ingredient.name}`} className="mt-6">
                <h3 className="text-base font-semibold capitalize text-slate-800">{ingredient.name}</h3>
                {ingredient.approximate_name_match ? (
                  <p className="text-xs text-amber-700">
                    Approximate name match: verify that this is the intended ingredient.
                  </p>
                ) : null}

                {!ingredient.label ? (
                  <p className="mt-1 text-sm text-slate-500">
                    No label stored for this ingredient. This does not mean there are no warnings.
                  </p>
                ) : (
                  <>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge tone="info">Retrieved evidence</Badge>
                      <Badge tone="neutral">{ingredient.label.label_type}</Badge>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      Label: {ingredient.label.title}
                      <br />
                      Label date: {ingredient.label.effective_date ?? "not recorded"} · version{" "}
                      {ingredient.label.version} · retrieved {ingredient.label.retrieved_at.slice(0, 10)}
                      <br />
                      <a
                        href={ingredient.label.url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-brand-700 underline"
                      >
                        Source: DailyMed, National Library of Medicine
                      </a>
                    </p>

                    <div className="mt-3 space-y-2">
                      {ingredient.label.sections.map((s, index) => (
                        <details
                          key={`${s.code}-${index}`}
                          open={s.code === BOXED_WARNING}
                          className="rounded-xl border border-brand-100 p-3"
                        >
                          <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                            {s.code === BOXED_WARNING ? "Boxed warning: " : ""}
                            {s.title}
                          </summary>
                          <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{s.text}</p>
                        </details>
                      ))}
                    </div>
                  </>
                )}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
