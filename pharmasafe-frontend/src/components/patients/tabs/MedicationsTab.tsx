import { Info, Pill, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";
import { Card, CardHeader } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import type {
  Medication,
  Prescription,
  PrescriptionItem,
} from "../../../types";

interface MedicationsTabProps {
  prescriptions: Prescription[];
  medications: Medication[];
}

type StatusFilter = "all" | "draft" | "confirmed";

interface FlattenedItem {
  item: PrescriptionItem;
  prescription: Prescription;
}

const sourceTone: Record<string, BadgeTone> = {
  manual_entry: "neutral",
  ocr: "info",
};

function formatSourceLabel(source: string | null | undefined): string {
  if (!source) return "Unknown source";
  if (source === "manual_entry") return "Manual entry";
  if (source === "ocr") return "OCR";
  return source;
}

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

function ConfidenceBar({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(1, value));
  const percent = Math.round(clamped * 100);
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`Confidence ${percent}%`}
        className="h-1.5 w-20 overflow-hidden rounded-full bg-brand-100"
      >
        <span
          aria-hidden="true"
          className="block h-full rounded-full bg-brand-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="text-xs text-slate-500">{percent}%</span>
    </div>
  );
}

function NormalizedCell({ medication }: { medication?: Medication }) {
  if (!medication) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  const hasNormalized =
    medication.normalized_name &&
    medication.normalized_name.trim().length > 0;

  if (!hasNormalized) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          Not normalized yet
        </span>
        {medication.rxnorm_code ? (
          <span className="font-mono text-xs text-slate-500">
            {medication.rxnorm_code}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <p className="text-sm text-slate-800">{medication.normalized_name}</p>
      {medication.rxnorm_code ? (
        <p className="font-mono text-xs text-slate-500">
          {medication.rxnorm_code}
        </p>
      ) : null}
    </div>
  );
}

function SourceBadge({ source }: { source: string | null | undefined }) {
  const key = source ?? "";
  const tone = sourceTone[key] ?? "neutral";
  return <Badge tone={tone}>{formatSourceLabel(source)}</Badge>;
}

function StatusBadge({ status }: { status: Prescription["status"] }) {
  return (
    <Badge tone={status === "draft" ? "warning" : "success"}>
      {status === "draft" ? "Draft" : "Confirmed"}
    </Badge>
  );
}

export function MedicationsTab({
  prescriptions,
  medications,
}: MedicationsTabProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const medicationById = useMemo(() => {
    const map = new Map<number, Medication>();
    medications.forEach((m) => map.set(m.id, m));
    return map;
  }, [medications]);

  const flattened = useMemo<FlattenedItem[]>(() => {
    const result: FlattenedItem[] = [];
    prescriptions.forEach((prescription) => {
      (prescription.items ?? []).forEach((item) => {
        result.push({ item, prescription });
      });
    });
    return result.sort((a, b) => {
      const dateA = a.prescription.issued_date
        ? new Date(a.prescription.issued_date).getTime()
        : 0;
      const dateB = b.prescription.issued_date
        ? new Date(b.prescription.issued_date).getTime()
        : 0;
      return dateB - dateA;
    });
  }, [prescriptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return flattened.filter(({ item, prescription }) => {
      if (statusFilter !== "all" && prescription.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const medication = medicationById.get(item.medication_id);
      const haystack = [
        item.raw_text ?? "",
        medication?.name ?? "",
        medication?.normalized_name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [flattened, query, statusFilter, medicationById]);

  const hasAnyItems = flattened.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-2xl border border-sky-100 bg-sky-50 p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sky-700">
          <Info className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-sky-700 sm:text-sm">
          Original text is always preserved. Normalized names are suggestions
          and never replace what was written.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Prescription items"
          subtitle={`${filtered.length} of ${flattened.length} item${
            flattened.length === 1 ? "" : "s"
          }`}
          icon={<Pill className="h-4 w-4" aria-hidden="true" />}
        >
          <Badge tone="neutral">{filtered.length}</Badge>
        </CardHeader>

        {hasAnyItems ? (
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="medications-filter"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Filter by name
              </label>
              <input
                id="medications-filter"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search as-written or normalized names"
                className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              />
            </div>
            <div className="sm:w-48">
              <label
                htmlFor="medications-status"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Status
              </label>
              <select
                id="medications-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as StatusFilter)
                }
                className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <option value="all">All</option>
                <option value="draft">Draft</option>
                <option value="confirmed">Confirmed</option>
              </select>
            </div>
          </div>
        ) : null}

        {!hasAnyItems ? (
          <EmptyState
            title="No prescription items yet"
            description="Items will appear here once a prescription is recorded for this patient."
            action={
              <Link
                to="prescriptions/new"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New prescription
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No items match the current filters"
            description="Try a different name or switch the status filter."
          />
        ) : (
          <>
            <div className="hidden lg:block">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        As written
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Normalized name
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Dose
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Frequency
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Duration
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Route
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Prescription
                      </th>
                      <th scope="col" className="py-2.5 pr-3 font-medium">
                        Source
                      </th>
                      <th scope="col" className="py-2.5 font-medium">
                        Confidence
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-100">
                    {filtered.map(({ item, prescription }) => {
                      const medication = medicationById.get(item.medication_id);
                      const asWritten =
                        item.raw_text && item.raw_text.trim().length > 0
                          ? item.raw_text
                          : (medication?.name ?? `Medication #${item.medication_id}`);

                      return (
                        <tr key={item.id} className="align-top">
                          <td className="py-3 pr-3 font-medium text-slate-800">
                            {asWritten}
                          </td>
                          <td className="py-3 pr-3">
                            <NormalizedCell medication={medication} />
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {item.dose ?? "—"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {item.frequency ?? "—"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {item.duration ?? "—"}
                          </td>
                          <td className="py-3 pr-3 text-slate-600">
                            {item.route ?? "—"}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-col gap-1.5">
                              <span className="text-xs text-slate-500">
                                {formatDate(prescription.issued_date)}
                              </span>
                              <StatusBadge status={prescription.status} />
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <SourceBadge source={prescription.source} />
                          </td>
                          <td className="py-3">
                            {item.confidence === null ||
                            item.confidence === undefined ? (
                              <span className="text-xs text-slate-400">—</span>
                            ) : (
                              <ConfidenceBar value={item.confidence} />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <ul className="space-y-3 lg:hidden">
              {filtered.map(({ item, prescription }) => {
                const medication = medicationById.get(item.medication_id);
                const asWritten =
                  item.raw_text && item.raw_text.trim().length > 0
                    ? item.raw_text
                    : (medication?.name ?? `Medication #${item.medication_id}`);

                return (
                  <li
                    key={item.id}
                    className="rounded-2xl border border-brand-100 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-800">
                          {asWritten}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {medication?.normalized_name ?? "Not normalized yet"}
                          {medication?.rxnorm_code ? (
                            <span className="ml-1.5 font-mono">
                              {medication.rxnorm_code}
                            </span>
                          ) : null}
                        </p>
                      </div>
                      <StatusBadge status={prescription.status} />
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-slate-400">Dose</dt>
                        <dd className="text-slate-700">{item.dose ?? "—"}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Frequency</dt>
                        <dd className="text-slate-700">
                          {item.frequency ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Duration</dt>
                        <dd className="text-slate-700">
                          {item.duration ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-400">Route</dt>
                        <dd className="text-slate-700">{item.route ?? "—"}</dd>
                      </div>
                    </dl>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-brand-100 pt-3">
                      <div className="flex items-center gap-2">
                        <SourceBadge source={prescription.source} />
                        <span className="text-xs text-slate-500">
                          {formatDate(prescription.issued_date)}
                        </span>
                      </div>
                      {item.confidence === null ||
                      item.confidence === undefined ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <ConfidenceBar value={item.confidence} />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}