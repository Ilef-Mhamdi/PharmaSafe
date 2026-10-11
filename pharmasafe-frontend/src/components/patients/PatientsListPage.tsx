import { ChevronRight, Plus, Search, Stethoscope } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listPatients } from "../../api/patients";
import { PatientFormModal } from "../../components/patients/PatientFormModal";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorState } from "../../components/ui/ErrorState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import type { Patient } from "../../types";

type LoadState = "loading" | "ready" | "error";
type SortOption = "name-asc" | "name-desc" | "youngest" | "oldest";

const PAGE_SIZE = 10;

const sortOptions: { value: SortOption; label: string }[] = [
  { value: "name-asc", label: "Name A-Z" },
  { value: "name-desc", label: "Name Z-A" },
  { value: "youngest", label: "Youngest first" },
  { value: "oldest", label: "Oldest first" },
];

const sexTone: Record<string, BadgeTone> = {
  female: "info",
  male: "success",
  other: "neutral",
};

function getInitials(patient: Patient): string {
  const first = patient.first_name?.charAt(0) ?? "";
  const last = patient.last_name?.charAt(0) ?? "";
  const initials = `${first}${last}`.trim();
  return initials ? initials.toUpperCase() : "?";
}

function computeAge(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function PatientsListPage() {
  const navigate = useNavigate();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState<SortOption>("name-asc");
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const data = await listPatients({ limit: 500 });
      setPatients(data);
      setState("ready");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
      setPage(1);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [searchInput]);

  const filteredSorted = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const result = q
      ? patients.filter((p) =>
          `${p.first_name} ${p.last_name}`.toLowerCase().includes(q)
        )
      : [...patients];

    result.sort((a, b) => {
      const nameA = `${a.first_name} ${a.last_name}`.toLowerCase();
      const nameB = `${b.first_name} ${b.last_name}`.toLowerCase();
      switch (sort) {
        case "name-asc":
          return nameA.localeCompare(nameB);
        case "name-desc":
          return nameB.localeCompare(nameA);
        case "youngest": {
          const dateA = a.date_of_birth
            ? new Date(a.date_of_birth).getTime()
            : Number.POSITIVE_INFINITY;
          const dateB = b.date_of_birth
            ? new Date(b.date_of_birth).getTime()
            : Number.POSITIVE_INFINITY;
          return dateB - dateA;
        }
        case "oldest": {
          const dateA = a.date_of_birth
            ? new Date(a.date_of_birth).getTime()
            : Number.POSITIVE_INFINITY;
          const dateB = b.date_of_birth
            ? new Date(b.date_of_birth).getTime()
            : Number.POSITIVE_INFINITY;
          return dateA - dateB;
        }
        default:
          return 0;
      }
    });

    return result;
  }, [patients, debouncedQuery, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredSorted.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSorted.slice(start, start + PAGE_SIZE);
  }, [filteredSorted, safePage]);

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    patientId: number
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      navigate(`/patients/${patientId}`);
    }
  };

  const handleSaved = (patient: Patient) => {
    setModalOpen(false);
    navigate(`/patients/${patient.id}`);
  };

  return (
    <div>
      <PageHeader
        title="Patients"
        description="Select a patient to review their medication history and reconciliation status."
        action={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New patient
          </Button>
        }
      />

      <Card className="mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="patient-search"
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
                id="patient-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name"
                className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              />
            </div>
          </div>
          <div className="sm:w-56">
            <Select
              label="Sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortOption);
                setPage(1);
              }}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {filteredSorted.length} result
          {filteredSorted.length === 1 ? "" : "s"}
          {debouncedQuery ? ` for “${debouncedQuery}”` : ""}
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
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
            ))}
          </div>
        ) : state === "error" ? (
          <ErrorState onRetry={() => void load()} />
        ) : filteredSorted.length === 0 ? (
          debouncedQuery ? (
            <EmptyState
              title={`No match for “${debouncedQuery}”`}
              description="Try a different name or clear the search field."
              action={
                <Button
                  variant="secondary"
                  onClick={() => setSearchInput("")}
                >
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No patients yet"
              description="Add a patient record to begin a medication review."
              action={
                <Button onClick={() => setModalOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New patient
                </Button>
              }
            />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Patient
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Age
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Date of birth
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Sex
                    </th>
                    <th scope="col" className="py-2.5 pr-3 font-medium">
                      Added on
                    </th>
                    <th scope="col" className="py-2.5 font-medium">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-100">
                  {paginated.map((patient) => {
                    const age = computeAge(patient.date_of_birth);
                    return (
                      <tr
                        key={patient.id}
                        tabIndex={0}
                        role="link"
                        aria-label={`Open patient ${patient.first_name} ${patient.last_name}`}
                        onClick={() => navigate(`/patients/${patient.id}`)}
                        onKeyDown={(event) =>
                          handleRowKeyDown(event, patient.id)
                        }
                        className="cursor-pointer transition-colors hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50"
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
                              {getInitials(patient)}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {patient.first_name} {patient.last_name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {age === null ? "—" : `${age} y`}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {formatDate(patient.date_of_birth)}
                        </td>
                        <td className="py-3 pr-3">
                          {patient.sex ? (
                            <Badge
                              tone={sexTone[patient.sex] ?? "neutral"}
                            >
                              {patient.sex}
                            </Badge>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {formatDate(patient.created_at)}
                        </td>
                        <td className="py-3 text-right">
                          <ChevronRight
                            className="ml-auto h-4 w-4 text-slate-400"
                            aria-hidden="true"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="space-y-3 md:hidden">
              {paginated.map((patient) => {
                const age = computeAge(patient.date_of_birth);
                return (
                  <li key={patient.id}>
                    <button
                      type="button"
                      onClick={() => navigate(`/patients/${patient.id}`)}
                      className="flex w-full items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4 text-left transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
                        {getInitials(patient)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-800">
                          {patient.first_name} {patient.last_name}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {age === null ? "Age not recorded" : `${age} y`} ·{" "}
                          {formatDate(patient.date_of_birth)}
                        </p>
                        <div className="mt-2 flex items-center gap-2">
                          {patient.sex ? (
                            <Badge tone={sexTone[patient.sex] ?? "neutral"}>
                              {patient.sex}
                            </Badge>
                          ) : null}
                          <span className="text-xs text-slate-500">
                            Added {formatDate(patient.created_at)}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className="mt-1 h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>

            {totalPages > 1 ? (
              <nav
                aria-label="Pagination"
                className="mt-5 flex items-center justify-between gap-3 border-t border-brand-100 pt-4"
              >
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <ul className="flex items-center gap-1">
                  {Array.from({ length: totalPages }).map((_, index) => {
                    const pageNumber = index + 1;
                    const isCurrent = pageNumber === safePage;
                    return (
                      <li key={pageNumber}>
                        <button
                          type="button"
                          onClick={() => setPage(pageNumber)}
                          aria-current={isCurrent ? "page" : undefined}
                          className={`min-w-[2.25rem] rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${
                            isCurrent
                              ? "bg-brand-600 text-white"
                              : "text-slate-600 hover:bg-brand-50"
                          }`}
                        >
                          {pageNumber}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  className="rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </nav>
            ) : null}
          </>
        )}
      </Card>

      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <Stethoscope className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-slate-500 sm:text-sm">
          Patient records support pharmacist review. Clinical decisions remain
          with the healthcare professional.
        </p>
      </div>

      <PatientFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={handleSaved}
      />
    </div>
  );
}