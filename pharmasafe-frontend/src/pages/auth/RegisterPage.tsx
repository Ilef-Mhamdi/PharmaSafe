// src/pages/auth/RegisterPage.tsx
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FlaskConical,
  Lock,
  Mail,
  Settings,
  ShieldCheck,
  Stethoscope,
  User,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FitToScreen } from "../../components/layout/FitToScreen";
import { Logo } from "../../components/layout/Logo";
import { useAuth } from "../../context/AuthContext";
import type { UserRole } from "../../types";
import { AuthSidePanel } from "./AuthSidePanel";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

interface RoleOption {
  value: UserRole;
  title: string;
  description: string;
  icon: LucideIcon;
}

const roleOptions: RoleOption[] = [
  { value: "pharmacist", title: "Pharmacist", description: "Review patients and reconcile medications", icon: Stethoscope },
  { value: "researcher", title: "Researcher", description: "Explore data and evaluation results", icon: FlaskConical },
  { value: "administrator", title: "Admin", description: "Manage users and audit logs", icon: Settings },
];

type PasswordStrength = "weak" | "medium" | "strong";

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  consent?: string;
}

function getPasswordStrength(password: string): PasswordStrength {
  let score = 0;
  if (password.length >= MIN_PASSWORD_LENGTH) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 2) return "weak";
  if (score <= 4) return "medium";
  return "strong";
}

const strengthSegments: Record<PasswordStrength, number> = { weak: 1, medium: 2, strong: 3 };
const strengthBarColor: Record<PasswordStrength, string> = {
  weak: "bg-red-400",
  medium: "bg-amber-400",
  strong: "bg-matcha-500",
};
const strengthLabel: Record<PasswordStrength, string> = {
  weak: "Weak",
  medium: "Medium",
  strong: "Strong",
};

/* ---------- small building blocks ---------- */

function inputClass(hasError: boolean, withToggle = false) {
  return `w-full rounded-xl border-2 bg-white/90 py-2 pl-10 ${
    withToggle ? "pr-10" : "pr-3"
  } text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 ${
    hasError ? "border-red-300" : "border-matcha-200 focus:border-matcha-400"
  }`;
}

function Field({
  id,
  label,
  icon: Icon,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-bold text-matcha-900">
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-matcha-500"
          aria-hidden="true"
        />
        {children}
      </div>
      {hint}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-[11px] font-semibold leading-4 text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function VisibilityToggle({
  shown,
  onToggle,
  label,
}: {
  shown: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={shown ? `Hide ${label}` : `Show ${label}`}
      aria-pressed={shown}
      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-matcha-500 transition-colors hover:bg-matcha-100 hover:text-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
    >
      {shown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/* ---------- page ---------- */

export function RegisterPage() {
  const { session, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<UserRole>("pharmacist");
  const [consent, setConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (session) {
      navigate("/dashboard", { replace: true });
    }
  }, [session, navigate]);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const segments = strengthSegments[strength];

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!name.trim()) next.name = "Please enter your full name.";
    const trimmedEmail = email.trim();
    if (!trimmedEmail) next.email = "Please enter your email.";
    else if (!EMAIL_PATTERN.test(trimmedEmail)) next.email = "Please enter a valid email.";
    if (!password) next.password = "Please choose a password.";
    else if (password.length < MIN_PASSWORD_LENGTH)
      next.password = `At least ${MIN_PASSWORD_LENGTH} characters.`;
    if (!confirmPassword) next.confirmPassword = "Please confirm your password.";
    else if (confirmPassword !== password) next.confirmPassword = "Passwords do not match.";
    if (!consent) next.consent = "Please acknowledge the decision-support role of PharmaSafe.";
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password, role);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : "We could not create the account. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // fixed inset-0: pinned to the window, the page can never scroll
    <div className="fixed inset-0 flex overflow-hidden bg-matcha-50 font-sans text-matcha-950">
      <AuthSidePanel />

      <div className="relative w-full overflow-hidden lg:w-1/2">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 right-0 h-80 w-80 rounded-full bg-matcha-200/60 blur-3xl animate-soft-pulse" />
          <div className="absolute bottom-0 -left-16 h-72 w-72 rounded-full bg-matcha-300/40 blur-3xl animate-soft-pulse [animation-delay:3s]" />
        </div>

        {/* scales the card down to fit the window height, so nothing scrolls */}
        <FitToScreen className="max-w-xl">
          <div className="animate-fade-up">
            <div className="mb-3 flex justify-center lg:hidden">
              <Logo />
            </div>

            <div className="rounded-[1.75rem] border border-matcha-200 bg-matcha-50/90 p-5 shadow-leaf backdrop-blur sm:p-6">
              <h1 className="font-display text-2xl font-black leading-tight tracking-tight text-matcha-950 sm:text-3xl">
                Create your account
              </h1>
              <p className="mt-1 text-sm text-matcha-900/70">
                Join PharmaSafe and start reviewing medication with confidence.
              </p>

              <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
                {/* name + email */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="name" label="Full name" icon={User} error={errors.name}>
                    <input
                      id="name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Doe"
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? "name-error" : undefined}
                      className={inputClass(Boolean(errors.name))}
                    />
                  </Field>

                  <Field id="email" label="Email" icon={Mail} error={errors.email}>
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@pharmacy.com"
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "email-error" : undefined}
                      className={inputClass(Boolean(errors.email))}
                    />
                  </Field>
                </div>

                {/* password + confirm */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id="password"
                    label="Password"
                    icon={Lock}
                    error={errors.password}
                    hint={
                      password ? (
                        <div className="mt-1.5 flex items-center gap-2" aria-live="polite">
                          <div className="flex flex-1 gap-1">
                            {[1, 2, 3].map((i) => (
                              <span
                                key={i}
                                className={`h-1.5 flex-1 rounded-full transition-colors ${
                                  i <= segments ? strengthBarColor[strength] : "bg-matcha-200"
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-bold text-matcha-800">
                            {strengthLabel[strength]}
                          </span>
                        </div>
                      ) : null
                    }
                  >
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={`Min. ${MIN_PASSWORD_LENGTH} characters`}
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? "password-error" : undefined}
                      className={inputClass(Boolean(errors.password), true)}
                    />
                    <VisibilityToggle
                      shown={showPassword}
                      onToggle={() => setShowPassword((v) => !v)}
                      label="password"
                    />
                  </Field>

                  <Field id="confirmPassword" label="Confirm password" icon={Lock} error={errors.confirmPassword}>
                    <input
                      id="confirmPassword"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
                      className={inputClass(Boolean(errors.confirmPassword), true)}
                    />
                    <VisibilityToggle
                      shown={showConfirm}
                      onToggle={() => setShowConfirm((v) => !v)}
                      label="password confirmation"
                    />
                  </Field>
                </div>

                {/* role: compact row, description shown as tooltip */}
                <fieldset>
                  <legend className="mb-1 text-xs font-bold text-matcha-900">I am a…</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {roleOptions.map(({ value, title, description, icon: Icon }) => {
                      const selected = role === value;
                      return (
                        <label
                          key={value}
                          title={description}
                          className={`relative flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-2 py-2 text-sm font-bold transition-all focus-within:ring-4 focus-within:ring-matcha-200 ${
                            selected
                              ? "border-matcha-500 bg-matcha-100 text-matcha-950 shadow-soft"
                              : "border-matcha-200 bg-white/80 text-matcha-800 hover:border-matcha-300"
                          }`}
                        >
                          <input
                            type="radio"
                            name="role"
                            value={value}
                            checked={selected}
                            onChange={() => setRole(value)}
                            className="sr-only"
                          />
                          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">{title}</span>
                          {selected ? (
                            <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-matcha-600 text-white">
                              <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            </span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                {/* consent */}
                <div>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 p-2.5 transition-colors ${
                      errors.consent ? "border-red-300 bg-red-50/60" : "border-matcha-200 bg-matcha-100/60"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      aria-invalid={Boolean(errors.consent)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-matcha-300 text-matcha-600 focus:ring-matcha-300"
                    />
                    <span className="text-xs leading-5 text-matcha-900/85">
                      <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-matcha-600" aria-hidden="true" />
                      I understand PharmaSafe is a <strong>decision-support tool</strong> and the final clinical
                      decision stays with me.
                    </span>
                  </label>
                  {errors.consent ? (
                    <p className="mt-1 text-[11px] font-semibold text-red-700">{errors.consent}</p>
                  ) : null}
                </div>

                {formError ? (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {formError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-matcha-700 text-sm font-extrabold text-white shadow-leaf transition-all hover:-translate-y-0.5 hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {submitting ? "Creating account…" : "Create account"}
                  {!submitting ? (
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  ) : null}
                </button>
              </form>

              <p className="mt-3 text-center text-sm text-matcha-900/75">
                Already registered?{" "}
                <Link to="/login" className="font-extrabold text-matcha-700 underline-offset-4 hover:underline">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        </FitToScreen>
      </div>
    </div>
  );
}