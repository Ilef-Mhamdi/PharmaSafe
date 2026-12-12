import { apiClient } from "./client";
import type { AnalysisSummary, SavedAlert } from "../types/alerts";

export async function listOpenAlerts(): Promise<SavedAlert[]> {
  return (await apiClient.get<SavedAlert[]>("/alerts", { params: { status: "open", limit: 1000 } })).data;
}

export async function updateAlert(id: number, status: "reviewed" | "dismissed"): Promise<SavedAlert> {
  return (await apiClient.patch<SavedAlert>(`/alerts/${id}`, { status })).data;
}

export async function listRecentAnalyses(): Promise<AnalysisSummary[]> {
  return (await apiClient.get<AnalysisSummary[]>("/analyses/recent", { params: { limit: 8 } })).data;
}
