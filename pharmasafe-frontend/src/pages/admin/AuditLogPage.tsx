// src/pages/admin/AuditLogPage.tsx
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiErrorMessage, listAudit } from "../../api/admin";
import type { AuditEntry } from "../../types/admin";

const PAGE_SIZE = 100;

const inputCls =
  "rounded-xl border-2 border-matcha-200 bg-white/90 px-3 py-2 text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200";

function statusTone(code: number | null): string {
  if (code === null) return "bg-matcha-100 text-matcha-800";
  if (code >= 500) return "bg-red-100 text-red-700";
  if (code >= 400) return "bg-amber-100 text-amber-800";
  return "bg-matcha-200 text-matcha-900";
}

export default function AuditLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  // what the user is typing vs what is currently applied
  const [actionInput, setActionInput] = useState("");
  const [userIdInput, setUserIdInput] = useState("");
  const [applied, setApplied] = useState<{ action: string; userId: string }>({ action: "", userId: "" });

  const load = useCallback(
    async (skip: number) => {
      setLoading(true);
      setError(null);
      try {
        const uid = applied.userId.trim() === "" ? NaN : Number(applied.userId);
        const data = await listAudit({
          user_id: Number.isFinite(uid) ? uid : undefined,
          action: applied.action.trim() || undefined,
          skip,
          limit: PAGE_SIZE,
        });
        setEntries((prev) => (skip === 0 ? data : [...prev, ...data]));
        setHasMore(data.length === PAGE_SIZE);
      } catch (err) {
        setError(apiErrorMessage(err, "Could not load the audit log."));
      } finally {
        setLoading(false);
      }
    },
    [applied],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  const handleFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setApplied({ action: actionInput, userId: userIdInput });
  };

  return (
    <div className="space-y-5 font-sans text-matcha-950">
      <div>
        <h1 className="font-display text-3xl font-black tracking-tight">Audit log</h1>
        <p className="mt-1 text-sm text-matcha-900/70">
          Who did what, and when. Entries cannot be edited or deleted. Request contents are never stored, only the action and its outcome.
        </p>
      </div>

      <form onSubmit={handleFilter} className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="af-action" className="mb-1 block text-xs font-bold text-matcha-900">Action contains</label>
          <input
            id="af-action"
            className={inputCls}
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            placeholder="e.g. login, POST /patients"
          />
        </div>
        <div>
          <label htmlFor="af-user" className="mb-1 block text-xs font-bold text-matcha-900">User id</label>
          <input
            id="af-user"
            inputMode="numeric"
            className={`${inputCls} w-28`}
            value={userIdInput}
            onChange={(e) => setUserIdInput(e.target.value)}
            placeholder="any"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-matcha-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
        >
          Apply filters
        </button>
        <button
          type="button"
          onClick={() => void load(0)}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-matcha-200 bg-white/80 px-3 py-2 text-sm font-bold text-matcha-800 hover:border-matcha-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </button>
      </form>

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-matcha-200 bg-matcha-50 shadow-soft">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-matcha-200 bg-matcha-100/70 text-xs font-bold uppercase tracking-wider text-matcha-800">
            <tr>
              <th className="px-4 py-3">Time</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">IP</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 && !loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-matcha-800/70">No entries.</td></tr>
            ) : (
              entries.map((e) => (
                <tr key={e.id} className="border-b border-matcha-100 last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-matcha-900/80">
                    {new Date(e.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    {e.user_id !== null ? (
                      <>
                        #{e.user_id}
                        {e.user_role ? <span className="ml-2 text-xs text-matcha-800/70">{e.user_role}</span> : null}
                      </>
                    ) : (
                      <span className="text-matcha-800/60">unknown</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs">{e.action}</td>
                  <td className="px-4 py-2.5">
                    {e.status_code !== null ? (
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${statusTone(e.status_code)}`}>
                        {e.status_code}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 text-matcha-900/70">{e.ip ?? ""}</td>
                </tr>
              ))
            )}
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-4 text-center text-matcha-800/70">Loading…</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {hasMore && !loading ? (
        <button
          type="button"
          onClick={() => void load(entries.length)}
          className="rounded-xl border-2 border-matcha-200 bg-white/80 px-4 py-2 text-sm font-bold text-matcha-800 hover:border-matcha-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
        >
          Load older entries
        </button>
      ) : null}
    </div>
  );
}