import { Loader2, Pill, Plus, Search } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createMedication, listMedications } from "../../api/medications";
import type { Medication } from "../../types";

interface MedicationComboboxProps {
  value: Medication | null;
  onChange: (medication: Medication | null) => void;
  label?: string;
  inputId?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

const SEARCH_DEBOUNCE_MS = 300;
const RESULT_LIMIT = 8;

export function MedicationCombobox({
  value,
  onChange,
  label = "Medication",
  inputId,
  ariaInvalid,
  ariaDescribedBy,
}: MedicationComboboxProps) {
  const generatedId = useMemo(
    () => `medication-combobox-${Math.random().toString(36).slice(2, 9)}`,
    []
  );
  const id = inputId ?? generatedId;
  const listboxId = `${id}-listbox`;

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Medication[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newStrength, setNewStrength] = useState("");
  const [newForm, setNewForm] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const displayValue = value
    ? `${value.name}${value.strength ? ` ${value.strength}` : ""}`
    : query;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setCreateOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (!open || createOpen) return;

    let cancelled = false;
    const handle = window.setTimeout(async () => {
      setSearching(true);
      setSearchFailed(false);
      try {
        const data = await listMedications({
          q: query.trim() || undefined,
          limit: RESULT_LIMIT,
        });
        if (!cancelled) {
          setResults(data);
        }
      } catch {
        if (!cancelled) {
          setSearchFailed(true);
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setSearching(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, open, createOpen]);

  const handleSelect = (medication: Medication) => {
    onChange(medication);
    setQuery("");
    setOpen(false);
  };

  const handleClear = () => {
    onChange(null);
    setQuery("");
    setOpen(false);
  };

  const openCreateForm = () => {
    setCreateOpen(true);
    setNewName(query.trim());
    setNewStrength("");
    setNewForm("");
    setCreateError(null);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    if (!newName.trim()) {
      setCreateError("Please enter a medication name.");
      return;
    }
    setCreating(true);
    try {
      const created = await createMedication({
        name: newName.trim(),
        strength: newStrength.trim() || undefined,
        form: newForm.trim() || undefined,
        source: "manual_entry",
      });
      onChange(created);
      setQuery("");
      setCreateOpen(false);
      setOpen(false);
    } catch {
      setCreateError(
        "We could not create this medication. Please try again."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full" ref={containerRef}>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-slate-700"
      >
        {label}
      </label>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />

        <input
          id={id}
          type="text"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-invalid={ariaInvalid ? true : undefined}
          aria-describedby={ariaDescribedBy}
          value={displayValue}
          onChange={(e) => {
            setQuery(e.target.value);
            if (value) onChange(null);
            setOpen(true);
            setCreateOpen(false);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search medications"
          className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
        />

        {open ? (
          <div className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-soft">
            {createOpen ? (
              <form className="space-y-3 p-4" onSubmit={handleCreate} noValidate>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Plus className="h-4 w-4 text-brand-600" aria-hidden="true" />
                  Create new medication
                </div>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Name"
                  aria-label="New medication name"
                  className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newStrength}
                    onChange={(e) => setNewStrength(e.target.value)}
                    placeholder="Strength (optional)"
                    aria-label="New medication strength"
                    className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                  />
                  <input
                    type="text"
                    value={newForm}
                    onChange={(e) => setNewForm(e.target.value)}
                    placeholder="Form (optional)"
                    aria-label="New medication form"
                    className="w-full rounded-xl border border-brand-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                  />
                </div>

                {createError ? (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
                  >
                    {createError}
                  </p>
                ) : null}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {creating ? (
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent"
                      />
                    ) : null}
                    Create
                  </button>
                </div>
              </form>
            ) : (
              <ul
                id={listboxId}
                role="listbox"
                className="max-h-64 overflow-y-auto py-1"
              >
                {searching ? (
                  <li className="flex items-center gap-2 px-4 py-3 text-sm text-slate-500">
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Searching…
                  </li>
                ) : searchFailed ? (
                  <li className="px-4 py-3 text-sm text-slate-500">
                    Search is temporarily unavailable. Try again or create a new
                    medication.
                  </li>
                ) : results.length === 0 ? (
                  <li className="px-4 py-3 text-sm text-slate-500">
                    No matches. You can create a new medication.
                  </li>
                ) : (
                  results.map((medication) => (
                    <li
                      key={medication.id}
                      role="option"
                      aria-selected={value?.id === medication.id}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelect(medication)}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                          <Pill className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-slate-800">
                            {medication.name}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-slate-500">
                            {[medication.strength, medication.form]
                              .filter(Boolean)
                              .join(" · ") || "No further details"}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))
                )}

                <li className="border-t border-brand-100">
                  <button
                    type="button"
                    onClick={openCreateForm}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-medium text-brand-700 hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Create new medication
                  </button>
                </li>

                {value ? (
                  <li className="border-t border-brand-100">
                    <button
                      type="button"
                      onClick={handleClear}
                      className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-slate-600 hover:bg-brand-50 focus:outline-none focus-visible:bg-brand-50"
                    >
                      Clear selection
                    </button>
                  </li>
                ) : null}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}