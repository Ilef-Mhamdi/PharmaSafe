import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSimilarCases, type SimilarCase, type SimilarCaseVariant, type SimilarCasesView } from "../../api/similarCases";
import { ReactionsNotice } from "../pharmacovigilance/ReportedReactions";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";

const VARIANTS: { key: SimilarCaseVariant; label: string }[] = [
  { key: "ingredients", label: "Ingredients" },
  { key: "ingredients_classes", label: "Ingredients + drug classes" },
];

const EMPTY_TEXT: Record<Exclude<SimilarCasesView["status"], "ok">, string> = {
  no_case_base: "The similar-case base has not been built yet (scripts/build_profile_embeddings.py --apply).",
  empty_profile: "This patient has no recorded medication linked to RxNorm, so there is nothing to compare.",
};

function Chips({ label, items, tone }: { label: string; items: string[]; tone: string }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-xs font-bold text-matcha-900/70">{label}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {items.map((item) => (
          <span key={item} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function CaseCard({ match }: { match: SimilarCase }) {
  const percent = Math.round(match.similarity * 100);
  const who = [match.sex, match.age_years !== null ? `${match.age_years} y` : null].filter(Boolean).join(", ");
  return (
    <li className="rounded-xl border border-matcha-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/patients/${match.case_patient_id}`}
          className="text-sm font-extrabold text-matcha-950 underline-offset-2 hover:underline"
        >
          Case #{match.case_patient_id}
          {who ? <span className="font-medium text-matcha-900/70"> ({who})</span> : null}
        </Link>
        <span className="text-xs font-bold text-matcha-900" title="Cosine similarity, not a probability">
          similarity {match.similarity.toFixed(2)}
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-matcha-100" aria-hidden="true">
        <div className="h-2 rounded-full bg-matcha-600" style={{ width: `${percent}%` }} />
      </div>
      <Chips label="In common" items={match.shared_ingredients} tone="bg-matcha-200 text-matcha-950" />
      <Chips label="Shared drug classes" items={match.shared_classes} tone="bg-sky-100 text-sky-900" />
      <Chips label="Only in this case" items={match.only_in_case} tone="bg-slate-100 text-slate-800" />
      <Chips label="Only in the current patient" items={match.only_in_patient} tone="bg-amber-100 text-amber-900" />
    </li>
  );
}

export function SimilarCasesPanel({ patientId }: { patientId: number }) {
  const [variant, setVariant] = useState<SimilarCaseVariant>("ingredients");
  const [data, setData] = useState<SimilarCasesView | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    setData(null);
    try {
      setData(await getSimilarCases(patientId, variant));
    } catch {
      setFailed(true);
    }
  }, [patientId, variant]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rounded-[1.75rem] border border-matcha-200 bg-white/80 p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-black text-matcha-950">Similar medication profiles</h2>
          <p className="mt-1 text-sm text-matcha-900/70">
            Retrieval aid: patients whose recorded ingredients resemble this patient's.
          </p>
        </div>
        <div role="radiogroup" aria-label="Comparison basis" className="flex gap-1 rounded-full bg-matcha-100 p-1">
          {VARIANTS.map((v) => (
            <button
              key={v.key}
              type="button"
              role="radio"
              aria-checked={variant === v.key}
              onClick={() => setVariant(v.key)}
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                variant === v.key ? "bg-matcha-700 text-white" : "text-matcha-900 hover:bg-matcha-200"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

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
          <p className="text-xs text-matcha-900/60">
            Method: {data.method}
            {data.vocabulary_version !== null ? ` (vocabulary version ${data.vocabulary_version})` : ""}.
          </p>
          {data.not_in_vocabulary.length > 0 ? (
            <p className="text-xs text-amber-800">
              Not compared (added after the case base was built): {data.not_in_vocabulary.join(", ")}.
            </p>
          ) : null}
          {data.ingredients_without_rxnorm_link > 0 ? (
            <p className="text-xs text-amber-800">
              {data.ingredients_without_rxnorm_link} recorded medication(s) have no RxNorm link and are not compared.
            </p>
          ) : null}
          {data.status !== "ok" ? (
            <p className="text-sm text-slate-500">{EMPTY_TEXT[data.status]}</p>
          ) : data.matches.length === 0 ? (
            <p className="text-sm text-slate-500">No other profiles in the case base.</p>
          ) : (
            <ol className="space-y-3">
              {data.matches.map((m) => (
                <CaseCard key={m.case_patient_id} match={m} />
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
