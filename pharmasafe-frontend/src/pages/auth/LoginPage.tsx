// src/pages/auth/LoginPage.tsx
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FitToScreen } from "../../components/layout/FitToScreen";
import { Logo } from "../../components/layout/Logo";
import { useAuth } from "../../context/AuthContext";
import { AuthSidePanel } from "./AuthSidePanel";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { session, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (session) {
      navigate("/dashboard", { replace: true });
    }
  }, [session, navigate]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const trimmedEmail = email.trim();
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setFormError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setFormError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "We could not complete sign-in. Please try again.";
      setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    // fixed inset-0: pinned to the window, the page can never scroll
    <div className="fixed inset-0 flex overflow-hidden bg-matcha-50 font-sans text-matcha-950">
      <AuthSidePanel />

      <div className="relative w-full overflow-hidden lg:w-1/2">
        {/* soft green atmosphere, same as RegisterPage */}
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 right-0 h-80 w-80 rounded-full bg-matcha-200/60 blur-3xl animate-soft-pulse" />
          <div className="absolute bottom-0 -left-16 h-72 w-72 rounded-full bg-matcha-300/40 blur-3xl animate-soft-pulse [animation-delay:3s]" />
        </div>

        {/* scales the card down to fit the window height, so nothing scrolls */}
        <FitToScreen className="max-w-md">
          <div className="animate-fade-up">
            <div className="mb-3 flex justify-center lg:hidden">
              <Logo />
            </div>

            <div className="rounded-[1.75rem] border border-matcha-200 bg-matcha-50/90 p-5 shadow-leaf backdrop-blur sm:p-7">
              <h1 className="font-display text-2xl font-black leading-tight tracking-tight text-matcha-950 sm:text-3xl">
                Welcome back
              </h1>
              <p className="mt-1 text-sm text-matcha-900/70">
                Sign in to your PharmaSafe workspace
              </p>

              <form className="mt-5 space-y-3.5" onSubmit={handleSubmit} noValidate>
                {/* Email */}
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1 block text-xs font-bold text-matcha-900"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-matcha-500"
                      aria-hidden="true"
                    />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@pharmacy.example"
                      className="w-full rounded-xl border-2 border-matcha-200 bg-white/90 py-2 pl-10 pr-3 text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 transition-colors focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1 block text-xs font-bold text-matcha-900"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-matcha-500"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border-2 border-matcha-200 bg-white/90 py-2 pl-10 pr-10 text-sm font-medium text-matcha-950 placeholder:text-matcha-700/40 transition-colors focus:border-matcha-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-matcha-500 transition-colors hover:bg-matcha-100 hover:text-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Remember me */}
                <div className="flex items-center">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-matcha-900/80">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="h-4 w-4 rounded border-matcha-300 text-matcha-600 focus:ring-matcha-300"
                    />
                    Remember me
                  </label>
                </div>

                {formError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
                  >
                    {formError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-matcha-700 text-sm font-extrabold text-white shadow-leaf transition-all hover:-translate-y-0.5 hover:bg-matcha-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {submitting ? (
                    <span
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                    />
                  ) : null}
                  {submitting ? "Signing in…" : "Sign in"}
                </button>
              </form>

              <p className="mt-4 text-center text-sm text-matcha-900/75">
                No account?{" "}
                <Link
                  to="/register"
                  className="font-extrabold text-matcha-700 underline-offset-4 hover:underline"
                >
                  Create one
                </Link>
              </p>
            </div>

            <p className="mt-5 text-center text-xs text-matcha-900/60">
              Decision-support tool for healthcare professionals.
            </p>
          </div>
        </FitToScreen>
      </div>
    </div>
  );
}