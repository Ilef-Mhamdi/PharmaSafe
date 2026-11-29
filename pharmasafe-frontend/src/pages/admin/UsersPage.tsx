// src/pages/admin/UsersPage.tsx
import { RefreshCw, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiErrorMessage, createUser, listUsers, updateUser } from "../../api/admin";
import { useAuth } from "../../context/AuthContext";
import type { UserRole } from "../../types";
import type { AdminUser } from "../../types/admin";

const ROLES: { value: UserRole; label: string }[] = [
  { value: "pharmacist", label: "Pharmacist" },
  { value: "researcher", label: "Researcher (read-only)" },
  { value: "administrator", label: "Administrator" },
];

const inputCls =
  "w-full rounded-xl border-2 border-matcha-200 bg-white/90 px-3 py-2 text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200";

export default function UsersPage() {
  const { session } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("pharmacist");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await listUsers());
    } catch (err) {
      setError(apiErrorMessage(err, "Could not load the users."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (updated: AdminUser) =>
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));

  const change = async (id: number, changes: { role?: UserRole; is_active?: boolean }) => {
    setBusyId(id);
    setError(null);
    try {
      replace(await updateUser(id, changes));
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update the user."));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setFormError("Name, email and a password of at least 8 characters are required.");
      return;
    }
    setCreating(true);
    try {
      const created = await createUser({ full_name: fullName.trim(), email: email.trim(), password, role });
      setUsers((prev) => [...prev, created]);
      setFullName("");
      setEmail("");
      setPassword("");
      setRole("pharmacist");
      setShowForm(false);
    } catch (err) {
      setFormError(apiErrorMessage(err, "Could not create the user."));
    } finally {
      setCreating(false);
    }
  };

  const isSelf = (u: AdminUser) => session?.email.toLowerCase() === u.email.toLowerCase();

  return (
    <div className="space-y-5 font-sans text-matcha-950">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-black tracking-tight">Users</h1>
          <p className="mt-1 text-sm text-matcha-900/70">
            Manage who can use PharmaSafe and what they are allowed to do. Role changes apply immediately on the server.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-matcha-200 bg-white/80 px-3 py-2 text-sm font-bold text-matcha-800 hover:border-matcha-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-matcha-700 px-3.5 py-2 text-sm font-extrabold text-white shadow-soft hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add user
          </button>
        </div>
      </div>

      {showForm ? (
        <form
          onSubmit={handleCreate}
          noValidate
          className="grid gap-3 rounded-2xl border border-matcha-200 bg-matcha-50 p-4 shadow-soft sm:grid-cols-2"
        >
          <div>
            <label htmlFor="nu-name" className="mb-1 block text-xs font-bold text-matcha-900">Full name</label>
            <input id="nu-name" className={inputCls} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="nu-email" className="mb-1 block text-xs font-bold text-matcha-900">Email</label>
            <input id="nu-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="nu-pass" className="mb-1 block text-xs font-bold text-matcha-900">Temporary password</label>
            <input
              id="nu-pass"
              type="password"
              autoComplete="new-password"
              className={inputCls}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 characters"
            />
          </div>
          <div>
            <label htmlFor="nu-role" className="mb-1 block text-xs font-bold text-matcha-900">Role</label>
            <select id="nu-role" className={inputCls} value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          {formError ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 sm:col-span-2">
              {formError}
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-matcha-700 px-4 py-2 text-sm font-extrabold text-white hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:opacity-60"
            >
              {creating ? "Creating…" : "Create user"}
            </button>
          </div>
        </form>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-matcha-200 bg-matcha-50 shadow-soft">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-matcha-200 bg-matcha-100/70 text-xs font-bold uppercase tracking-wider text-matcha-800">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-matcha-800/70">Loading…</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-matcha-800/70">No users.</td></tr>
            ) : (
              users.map((u) => {
                const self = isSelf(u);
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className="border-b border-matcha-100 last:border-0">
                    <td className="px-4 py-3 font-semibold">
                      {u.full_name}
                      {self ? <span className="ml-2 rounded-full bg-matcha-200 px-2 py-0.5 text-[11px] font-bold">you</span> : null}
                    </td>
                    <td className="px-4 py-3 text-matcha-900/80">{u.email}</td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Role of ${u.full_name}`}
                        value={u.role}
                        disabled={busy || self}
                        title={self ? "You cannot change your own role" : undefined}
                        onChange={(e) => void change(u.id, { role: e.target.value as UserRole })}
                        className="rounded-lg border-2 border-matcha-200 bg-white/90 px-2 py-1 text-sm font-medium focus:border-matcha-400 focus:outline-none disabled:opacity-60"
                      >
                        {ROLES.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
                          u.is_active ? "bg-matcha-200 text-matcha-900" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {u.is_active ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busy || self}
                        title={self ? "You cannot deactivate your own account" : undefined}
                        onClick={() => void change(u.id, { is_active: !u.is_active })}
                        className="rounded-lg border-2 border-matcha-200 px-3 py-1 text-xs font-bold text-matcha-800 hover:border-matcha-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 disabled:opacity-50"
                      >
                        {u.is_active ? "Deactivate" : "Reactivate"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}