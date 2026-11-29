// src/context/AuthContext.tsx
// Real authentication against the PharmaSafe API (JWT).
// The public interface (useAuth, session, login, register, logout) is unchanged,
// so the pages do not need to change.

import axios from "axios";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiClient } from "../api/client";
import { getToken, setToken, UNAUTHORIZED_EVENT } from "../api/token";
import type { Session, UserRole } from "../types";

const STORAGE_KEY = "pharmasafe_session";

interface ApiUser {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  user: ApiUser;
}

interface AuthContextValue {
  session: Session | null;
  login: (email: string, password: string) => Promise<Session>;
  register: (
    name: string,
    email: string,
    password: string
  ) => Promise<Session>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toSession(user: ApiUser): Session {
  return { name: user.full_name, email: user.email, role: user.role };
}

function readStoredSession(): Session | null {
  if (typeof window === "undefined") return null;
  // A session without a token is a leftover from the old mock login: ignore it.
  if (!getToken()) return null;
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

/** Turns an API / network error into a message the user can read. */
function getErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: unknown }>(err)) {
    if (!err.response) {
      return "Cannot reach the server. Is the backend running?";
    }
    const detail = err.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string } | undefined;
      if (first?.msg) return first.msg;
    }
  }
  return fallback;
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

  // If the API says the token is invalid or expired, drop the session.
  useEffect(() => {
    const handleUnauthorized = () => setSession(null);
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, []);

  // On first load, confirm the stored token is still valid and refresh the user's details.
  useEffect(() => {
    if (!getToken()) return;
    apiClient
      .get<ApiUser>("/auth/me")
      .then((res) => setSession(toSession(res.data)))
      .catch(() => {
        // 401 is handled by the client (logs out); a network error keeps the session.
      });
  }, []);

  const login = useCallback(
    async (email: string, password: string): Promise<Session> => {
      try {
        const res = await apiClient.post<TokenResponse>("/auth/login", {
          email: email.trim(),
          password,
        });
        setToken(res.data.access_token);
        const next = toSession(res.data.user);
        setSession(next);
        return next;
      } catch (err) {
        throw new Error(
          getErrorMessage(err, "We could not complete sign-in. Please try again.")
        );
      }
    },
    []
  );

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string
    ): Promise<Session> => {
      try {
        const res = await apiClient.post<TokenResponse>("/auth/register", {
          full_name: name.trim(),
          email: email.trim(),
          password,
        });
        setToken(res.data.access_token);
        const next = toSession(res.data.user);
        setSession(next);
        return next;
      } catch (err) {
        throw new Error(
          getErrorMessage(err, "We could not create the account. Please try again.")
        );
      }
    },
    []
  );

  const logout = useCallback(() => {
    setToken(null);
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