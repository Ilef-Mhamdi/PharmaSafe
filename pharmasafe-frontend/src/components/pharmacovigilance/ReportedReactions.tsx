import type { IngredientReactions, ReportedNotice } from "../../api/adverseEvents";
import { Badge } from "../ui/Badge";

/** The wording and the limits. Shown above every list of counts. */
export function ReactionsNotice({ notice }: { notice: ReportedNotice }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <p className="text-sm font-bold">{notice.statement}</p>
      <ul className="mt-2 list-disc space-y-0.5 pl-4">
        {notice.limits.map((limit) => (
          <li key={limit}>{limit}</li>
        ))}
      </ul>
    </div>
  );
}

export function IngredientReactionList({ ingredient }: { ingredient: IngredientReactions }) {
  return (
    <details className="rounded-xl border border-brand-100 p-3">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">
        <span className="capitalize">{ingredient.name}</span>
        <span className="font-normal text-slate-500">
          {ingredient.reactions.length > 0
            ? `: ${ingredient.reactions.length} most reported terms`
            : ": no imported data"}
        </span>
      </summary>

      {ingredient.approximate_name_match ? (
        <p className="mt-2 text-xs text-amber-700">
          Approximate name match: verify that this is the intended ingredient.
        </p>
      ) : null}

      {ingredient.reactions.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No report counts stored for this ingredient. This does not mean there are no reactions.
        </p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge tone="info">Retrieved evidence</Badge>
            <span>
              Source: openFDA (FDA Adverse Event Reporting System)
              {ingredient.retrieved_at ? ` · retrieved ${ingredient.retrieved_at.slice(0, 10)}` : ""}
            </span>
          </div>
          <table className="mt-2 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 text-xs uppercase text-slate-500">
                <th scope="col" className="py-1.5 font-medium">
                  Reported reaction term
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  Reports
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100">
              {ingredient.reactions.map((reaction) => (
                <tr key={reaction.term}>
                  <td className="py-1.5 text-slate-700">{reaction.term}</td>
                  <td className="py-1.5 text-right tabular-nums text-slate-700">
                    {reaction.report_count?.toLocaleString() ?? "not recorded"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {ingredient.query_note ? (
            <p className="mt-2 break-all text-[11px] text-slate-400">{ingredient.query_note}</p>
          ) : null}
        </>
      )}
    </details>
  );
}
