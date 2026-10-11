// TEMPORARY STAND-IN: This auth context is a local mock until the backend exposes real authentication endpoints.
// All persistence and credential checks are isolated here so pages remain unchanged when JWT calls replace this module.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, UserRole } from "../types";

const STORAGE_KEY = "pharmasafe_session";
const LOGIN_LATENCY_MS = 600;
const MIN_PASSWORD_LENGTH = 6;

interface AuthContextValue {
  session: Session | null;
  login: (email: string, password: string) => Promise<Session>;
  register: (
    name: string,
    email: string,
    password: string,
    role: UserRole
  ) => Promise<Session>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      typeof parsed?.name === "string" &&
      typeof parsed?.email === "string" &&
      typeof parsed?.role === "string"
    ) {
      return {
        name: parsed.name,
        email: parsed.email,
        role: parsed.role as UserRole,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: Session | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Storage access may be unavailable; session stays in memory only.
  }
}

function deriveNameFromEmail(email: string): string {
  const prefix = email.split("@")[0] ?? "";
  const cleaned = prefix.replace(/[._-]+/g, " ").trim();
  if (!cleaned) return "Pharmacist";
  return cleaned
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(() =>
    readStoredSession()
  );

  useEffect(() => {
    writeStoredSession(session);
  }, [session]);

  const login = useCallback(
    async (email: string, password: string): Promise<Session> => {
      const trimmedEmail = email.trim();
      const trimmedPassword = password.trim();

      await delay(LOGIN_LATENCY_MS);

      if (!trimmedEmail || !trimmedPassword) {
        throw new Error("Invalid credentials");
      }
      if (trimmedPassword.length < MIN_PASSWORD_LENGTH) {
        throw new Error("Invalid credentials");
      }

      const next: Session = {
        name: deriveNameFromEmail(trimmedEmail),
        email: trimmedEmail,
        role: "pharmacist",
      };
      setSession(next);
      return next;
    },
    []
  );

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      role: UserRole
    ): Promise<Session> => {
      const trimmedName = name.trim();
      const trimmedEmail = email.trim();
      const trimmedPassword = password.trim();

      await delay(LOGIN_LATENCY_MS);

      if (!trimmedName || !trimmedEmail || !trimmedPassword) {
        throw new Error("Invalid credentials");
      }

      const next: Session = {
        name: trimmedName,
        email: trimmedEmail,
        role,
      };
      setSession(next);
      return next;
    },
    []
  );

  const logout = useCallback(() => {
    setSession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ session, login, register, logout }),
    [session, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}