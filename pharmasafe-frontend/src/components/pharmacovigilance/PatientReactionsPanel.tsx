import { useCallback, useEffect, useState } from "react";
import { getPatientReactions, type PatientReactionsView } from "../../api/adverseEvents";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";
import { IngredientReactionList, ReactionsNotice } from "./ReportedReactions";

export function PatientReactionsPanel({ patientId }: { patientId: number }) {
  const [data, setData] = useState<PatientReactionsView | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    setData(null);
    try {
      setData(await getPatientReactions(patientId));
    } catch {
      setFailed(true);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft sm:p-6">
      <h2 className="font-display text-xl font-black text-matcha-950">Reported reactions (openFDA)</h2>
      <p className="mt-1 text-sm text-matcha-900/70">For the patient's current medications.</p>

      {failed ? (
        <ErrorState onRetry={() => void load()} />
      ) : !data ? (
        <div className="mt-4 space-y-3">
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-4 w-48" />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <ReactionsNotice notice={data} />
          {data.medications.length === 0 ? (
            <p className="text-sm text-slate-500">No current medications recorded for this patient.</p>
          ) : (
            data.medications.map((medication) => (
              <div key={medication.medication_id} className="space-y-2">
                <h3 className="text-sm font-bold text-matcha-950">{medication.medication_name}</h3>
                {medication.ingredients.map((ingredient) => (
                  <IngredientReactionList key={`${ingredient.drug_id}-${ingredient.name}`} ingredient={ingredient} />
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
