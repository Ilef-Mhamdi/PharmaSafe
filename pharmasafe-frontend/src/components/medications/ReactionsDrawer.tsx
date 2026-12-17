import { useCallback, useEffect, useState } from "react";
import { getMedicationReactions, type MedicationReactionsView } from "../../api/adverseEvents";
import { IngredientReactionList, ReactionsNotice } from "../pharmacovigilance/ReportedReactions";
import { Button } from "../ui/Button";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";

interface Props {
  medicationId: number;
  medicationName: string;
  onClose: () => void;
}

export function ReactionsDrawer({ medicationId, medicationName, onClose }: Props) {
  const [data, setData] = useState<MedicationReactionsView | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await getMedicationReactions(medicationId));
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
        aria-label="Reported reactions (openFDA)"
        className="h-full w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Reported reactions (openFDA)</h2>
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
          <div className="mt-4 space-y-3">
            <ReactionsNotice notice={data} />
            {data.medication.ingredients.map((ingredient) => (
              <IngredientReactionList key={`${ingredient.drug_id}-${ingredient.name}`} ingredient={ingredient} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
