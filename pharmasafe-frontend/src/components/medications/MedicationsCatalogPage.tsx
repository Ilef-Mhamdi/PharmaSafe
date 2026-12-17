import { Info, Pill, Plus, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { listMedications } from "../../api/medications";
import { MedicationFormModal } from "../../components/medications/MedicationFormModal";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Skeleton } from "../../components/ui/Skeleton";
import { ReferenceDrugsTab } from "../../components/medications/ReferenceDrugsTab";
import { DrugLabelPanel } from "../../components/medications/DrugLabelPanel";
import { ReactionsDrawer } from "../../components/medications/ReactionsDrawer";
import type { Medication } from "../../types";
import { useAuth } from "../../context/AuthContext";

type LoadState = "loading" | "ready" | "error";

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_INCREMENT = 50;

const sourceTone: Record<string, BadgeTone> = {
  manual_entry: "neutral",
  ocr: "info",
};

function formatSourceLabel(source: string | null | undefined): string {
  if (!source) return "Unknown";
  if (source === "manual_entry") return "Manual entry";
  if (source === "ocr") return "OCR";
  return source;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ClinicalMedicationsView() {
  const [medications, setMedications] = useState<Medication[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_INCREMENT);
  const [loadingMore, setLoadingMore] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [labelFor, setLabelFor] = useState<Medication | null>(null);
  const [reactionsFor, setReactionsFor] = useState<Medication | null>(null);
  const { session } = useAuth();
  const canWrite = session?.role !== "researcher";

  const load = useCallback(
    async (nextLimit: number, query: string) => {
      setState("loading");
      try {
        const data = await listMedications({
          q: query.trim() || undefined,
          limit: nextLimit,
        });
        setMedications(data);
        setState("ready");
      } catch {
        setState("error");
      }
    },
    []
  );

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
      setLimit(PAGE_INCREMENT);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    void load(limit, debouncedQuery);
  }, [load, limit, debouncedQuery]);

  const handleLoadMore = async () => {
    const nextLimit = limit + PAGE_INCREMENT;
    setLoadingMore(true);
    try {
      const data = await listMedications({
        q: debouncedQuery.trim() || undefined,
        limit: nextLimit,
      });
      setMedications(data);
      setLimit(nextLimit);
    } catch {
      setState("error");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSaved = (medication: Medication) => {
    setMedications((prev) => [medication, ...prev]);
    setModalOpen(false);
  };

  const isSearching = debouncedQuery.trim().length > 0;
  const canLoadMore = medications.length >= limit;

  return (
    <div>
      <PageHeader
        title="Medications"
        description="Local drug catalog"
        action={
          canWrite ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add medication
            </Button>
          ) : undefined
        }
      />

      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50 p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sky-700">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-sky-700 sm:text-sm">
          Normalized names and RxNorm codes are filled in after the terminology
          integration. Original names are never overwritten.
        </p>
      </div>

      <Card className="mb-6">
        <label
          htmlFor="medications-search"
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          Search
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="medications-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by name"
            className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {medications.length} result{medications.length === 1 ? "" : "s"}
          {isSearching ? ` for “${debouncedQuery}”` : ""}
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
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="mt-2 h-3 w-56" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            ))}
          </div>
        ) : state === "error" ? (
          <ErrorState onRetry={() => void load(limit, debouncedQuery)} />
        ) : medications.length === 0 ? (
          <EmptyState
            title="No medications found"
            description={
              isSearching
                ? "Try a different name or clear the search."
                : "Add a medication to start building the local catalog."
            }
            action={
              <Button onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add medication
              </Button>
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Medication
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Strength
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Form
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Normalized name
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      RxNorm code
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Source
                    </th>
                    <th scope="col" className="py-2.5 font-medium">
                      Added
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100">
                  {medications.map((medication) => (
                    <tr key={medication.id}>
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                            <Pill className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <span className="font-semibold text-slate-800">
                              {medication.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => setLabelFor(medication)}
                              className="mt-1 block text-xs font-medium text-brand-700 underline"
                            >
                              Official label (DailyMed)
                            </button>
                            <button
                              type="button"
                              onClick={() => setReactionsFor(medication)}
                              className="mt-1 block text-xs font-medium text-brand-700 underline"
                            >
                              Reported reactions (openFDA)
                            </button>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-slate-600">
                        {medication.strength ?? "—"}
                      </td>
                      <td className="py-3 pr-3 capitalize text-slate-600">
                        {medication.form ?? "—"}
                      </td>
                      <td className="py-3 pr-3">
                        {medication.normalized_name &&
                        medication.normalized_name.trim().length > 0 ? (
                          <span className="text-slate-800">
                            {medication.normalized_name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                            Pending normalization
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        {medication.rxnorm_code ? (
                          <span className="font-mono text-xs text-slate-600">
                            {medication.rxnorm_code}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-3">
                        <Badge
                          tone={
                            sourceTone[medication.source ?? ""] ?? "neutral"
                          }
                        >
                          {formatSourceLabel(medication.source)}
                        </Badge>
                      </td>
                      <td className="py-3 text-slate-600">
                        {formatDate(medication.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-3 md:hidden">
              {medications.map((medication) => (
                <li
                  key={medication.id}
                  className="rounded-2xl border border-brand-100 p-4"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      <Pill className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-800">
                        {medication.name}
                        {medication.strength ? (
                          <span className="ml-1.5 font-normal text-slate-500">
                            {medication.strength}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs capitalize text-slate-500">
                        {medication.form ?? "Form not recorded"}
                      </p>
                      <button
                        type="button"
                        onClick={() => setLabelFor(medication)}
                        className="mt-1 text-xs font-medium text-brand-700 underline"
                      >
                        Official label (DailyMed)
                      </button>
                      <button
                        type="button"
                        onClick={() => setReactionsFor(medication)}
                        className="mt-1 block text-xs font-medium text-brand-700 underline"
                      >
                        Reported reactions (openFDA)
                      </button>
                    </div>
                    <Badge
                      tone={sourceTone[medication.source ?? ""] ?? "neutral"}
                    >
                      {formatSourceLabel(medication.source)}
                    </Badge>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-brand-100 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-400">Normalized name</dt>
                      <dd className="text-slate-700">
                        {medication.normalized_name ?? (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                            Pending normalization
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">RxNorm code</dt>
                      <dd className="font-mono text-slate-700">
                        {medication.rxnorm_code ?? "—"}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-400">Added</dt>
                      <dd className="text-slate-700">
                        {formatDate(medication.created_at)}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            {canLoadMore ? (
              <div className="mt-5 flex justify-center border-t border-brand-100 pt-4">
                <button
                  type="button"
                  onClick={() => void handleLoadMore()}
                  disabled={loadingMore}
                  className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingMore ? (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"
                    />
                  ) : null}
                  Load more
                </button>
              </div>
            ) : null}
          </>
        )}
      </Card>

      {labelFor ? (
        <DrugLabelPanel
          key={labelFor.id}
          medicationId={labelFor.id}
          medicationName={labelFor.name}
          onClose={() => setLabelFor(null)}
        />
      ) : null}
      {reactionsFor ? (
        <ReactionsDrawer
          key={reactionsFor.id}
          medicationId={reactionsFor.id}
          medicationName={reactionsFor.name}
          onClose={() => setReactionsFor(null)}
        />
      ) : null}
      <MedicationFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}

export function MedicationsCatalogPage() {
  const [tab, setTab] = useState<"clinical" | "reference">("clinical");

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2" role="tablist">
        <Button
          role="tab"
          aria-selected={tab === "clinical"}
          variant={tab === "clinical" ? "primary" : "secondary"}
          onClick={() => setTab("clinical")}
        >
          Clinical records
        </Button>
        <Button
          role="tab"
          aria-selected={tab === "reference"}
          variant={tab === "reference" ? "primary" : "secondary"}
          onClick={() => setTab("reference")}
        >
          Reference drugs (RxNorm)
        </Button>
      </div>
      {tab === "clinical" ? <ClinicalMedicationsView /> : <ReferenceDrugsTab />}
    </div>
  );
}