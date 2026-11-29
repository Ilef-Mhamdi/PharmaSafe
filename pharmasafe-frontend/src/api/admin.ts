// src/api/admin.ts
import axios from "axios";
import type { AdminUser, AuditEntry } from "../types/admin";
import type { UserRole } from "../types";
import { apiClient } from "./client";

export function apiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: unknown }>(err)) {
    if (!err.response) return "Cannot reach the server. Is the backend running?";
    const detail = err.response.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string } | undefined;
      if (first?.msg) return first.msg;
    }
  }
  return fallback;
}

export async function listUsers(): Promise<AdminUser[]> {
  const res = await apiClient.get<AdminUser[]>("/users/");
  return res.data;
}

export async function createUser(payload: {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<AdminUser> {
  const res = await apiClient.post<AdminUser>("/users/", payload);
  return res.data;
}

export async function updateUser(
  id: number,
  changes: { role?: UserRole; is_active?: boolean },
): Promise<AdminUser> {
  const res = await apiClient.patch<AdminUser>(`/users/${id}`, changes);
  return res.data;
}

export async function listAudit(params: {
  user_id?: number;
  action?: string;
  skip?: number;
  limit?: number;
}): Promise<AuditEntry[]> {
  const res = await apiClient.get<AuditEntry[]>("/audit/", { params });
  return res.data;
}