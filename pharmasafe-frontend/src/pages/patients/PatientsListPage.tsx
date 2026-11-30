import { AlertCircle, Loader2, Plus, Search, UserRound, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useCanWrite } from "../../hooks/useCanWrite";
import { apiClient } from "../../api/client";
import type { Patient } from "../../types";

function errMsg(e: unknown): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => (x as { msg?: string }).msg ?? "Invalid input").join("; ");
  return "Something went wrong. Is the backend running?";
}

export default function PatientsListPage() {
  const navigate = useNavigate();
  const canWrite = useCanWrite();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<Patient[]>("/patients/", { params: { limit: 500 } });
      setPatients(res.data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => `${p.first_name} ${p.last_name}`.toLowerCase().includes(q));
  }, [patients, query]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!firstName.trim() || !lastName.trim()) {
      setFormError("First and last name are required.");
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.post<Patient>("/patients/", {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        date_of_birth: dob || null,
        sex: sex || null,
      });
      navigate(`/patients/${res.data.id}`);
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  const input =
    "w-full rounded-xl border border-matcha-200 bg-white px-3 py-2 text-sm text-matcha-900 outline-none focus:border-matcha-500 focus:ring-2 focus:ring-matcha-200";

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-matcha-900">Patients</h1>
          <p className="text-sm text-matcha-700">{patients.length} patient(s) on record</p>
        </div>

        {canWrite && (
        <button
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-matcha-600 px-4 py-2 text-sm font-medium text-white shadow-soft hover:bg-matcha-700"
        >
          {showForm ? <X size={16} /> : <Plus size={16} />}
          {showForm ? "Cancel" : "Add patient"}
        </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-matcha-200 bg-white p-5 shadow-soft">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm text-matcha-800">
              First name
              <input className={input} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm text-matcha-800">
              Last name
              <input className={input} value={lastName} onChange={(e) => setLastName(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm text-matcha-800">
              Date of birth (optional)
              <input type="date" className={input} value={dob} onChange={(e) => setDob(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm text-matcha-800">
              Sex (optional)
              <select className={input} value={sex} onChange={(e) => setSex(e.target.value)}>
                <option value="">—</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
          {formError && (
            <p className="flex items-center gap-2 text-sm text-red-700">
              <AlertCircle size={16} /> {formError}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-matcha-600 px-4 py-2 text-sm font-medium text-white hover:bg-matcha-700 disabled:opacity-60"
          >
            {saving && <Loader2 size={16} className="animate-spin" />}
            Create patient
          </button>
        </form>
      )}

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-matcha-500" />
        <input
          className={`${input} pl-9`}
          placeholder="Search by name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-matcha-700">
          <Loader2 size={16} className="animate-spin" /> Loading patients…
        </p>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="flex items-center gap-2">
            <AlertCircle size={16} /> {error}
          </p>
          <button onClick={() => void load()} className="mt-2 underline">
            Try again
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-matcha-300 p-8 text-center text-matcha-700">
          {patients.length === 0
            ? canWrite
              ? "No patients yet. Click “Add patient”."
              : "No patients yet."
            : "No patient matches your search."}
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {filtered.map((p) => (
            <li key={p.id}>
              <Link
                to={`/patients/${p.id}`}
                className="flex items-center gap-3 rounded-2xl border border-matcha-200 bg-white p-4 shadow-soft transition hover:border-matcha-400 hover:shadow-leaf"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-matcha-100 text-matcha-700">
                  <UserRound size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-matcha-900">
                    {p.first_name} {p.last_name}
                  </span>
                  <span className="block text-xs text-matcha-600">
                    #{p.id}
                    {p.date_of_birth ? ` · born ${p.date_of_birth}` : ""}
                    {p.sex ? ` · ${p.sex}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}