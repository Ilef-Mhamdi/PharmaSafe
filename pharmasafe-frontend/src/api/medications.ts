import { apiClient } from "./client";
import type { Medication } from "../types";

export async function listMedications(params?: { q?: string; limit?: number }) {
  return (await apiClient.get<Medication[]>("/medications/", { params })).data;
}
export async function createMedication(payload: {
  name: string;
  strength?: string | null;
  form?: string | null;
  source?: string;
}) {
  return (await apiClient.post<Medication>("/medications/", payload)).data;
}