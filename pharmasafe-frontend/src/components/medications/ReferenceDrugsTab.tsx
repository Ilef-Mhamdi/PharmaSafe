import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { listDrugs } from "../../api/drugs";
import type { Drug } from "../../types/drug";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { EmptyState } from "../ui/EmptyState";
import { ErrorState } from "../ui/ErrorState";
import { Skeleton } from "../ui/Skeleton";

type LoadState = "loading" | "ready" | "error";

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 50;

export function ReferenceDrugsTab() {
  const [drugs, setDrugs] = useState<Drug[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);

  const loadFirstPage = useCallback(async (q: string) => {
    const id = ++requestId.current;
    setState("loading");
    try {
      const data = await listDrugs({
        q: q.trim() || undefined,
        skip: 0,
        limit: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      setDrugs(data);
      setHasMore(data.length === PAGE_SIZE);
      setState("ready");
    } catch {
      if (id !== requestId.current) return;
      setState("error");
    }
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setQuery(searchInput);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    void loadFirstPage(query);
  }, [loadFirstPage, query]);

  const handleLoadMore = async () => {
    const id = ++requestId.current;
    setLoadingMore(true);
    try {
      const data = await listDrugs({
        q: query.trim() || undefined,
        skip: drugs.length,
        limit: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      setDrugs((prev) => [...prev, ...data]);
      setHasMore(data.length === PAGE_SIZE);
    } catch {
      if (id === requestId.current) setState("error");
    } finally {
      setLoadingMore(false);
    }
  };

  const isSearching = query.trim().length > 0;

  return (
    <div>
      <Card className="mb-6">
        <label
          htmlFor="reference-drugs-search"
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          Search reference drugs
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="reference-drugs-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name or known synonym"
            className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Read-only RxNorm ingredients used for interaction and allergy checks.
          {state === "ready"
            ? ` Showing ${drugs.length} drug${drugs.length === 1 ? "" : "s"}${
                isSearching ? ` matching ${query.trim()}` : ""
              }.`
            : ""}
        </p>
      </Card>

      <Card>
        {state === "loading" ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3 border-b border-brand-100 py-3 last:border-b-0"
              >
                <Skeleton className="h-4 w-48" />
                <Skeleton className="ml-auto h-4 w-20" />
              </div>
            ))}
          </div>
        ) : state === "error" ? (
          <ErrorState onRetry={() => void loadFirstPage(query)} />
        ) : drugs.length === 0 ? (
          <EmptyState
            title="No reference drugs found"
            description="Try a different name or clear the search."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Name
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      RxNorm code
                    </th>
                    <th scope="col" className="py-2.5 font-medium">
                      Type
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100">
                  {drugs.map((drug) => (
                    <tr key={drug.id}>
                      <td className="py-3 pr-3 font-semibold capitalize text-slate-800">
                        {drug.name}
                      </td>
                      <td className="py-3 pr-3 font-mono text-xs text-slate-600">
                        {drug.rxcui}
                      </td>
                      <td className="py-3">
                        <Badge tone="neutral">
                          {drug.tty === "IN" ? "Ingredient" : drug.tty}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {hasMore ? (
              <div className="mt-5 flex justify-center border-t border-brand-100 pt-4">
                <Button
                  variant="secondary"
                  loading={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </div>
  );
}