import { apiClient } from "./client";

export interface ResearchSummary {
  counts: {
    patients: number;
    prescriptions: number;
    medication_events: number;
    allergies: number;
  };
  normalization_coverage: {
    source: string;
    total: number;
    single_ingredient_code: number;
    multi_ingredient_name_only: number;
    unresolved: number;
  };
}

export async function getResearchSummary(): Promise<ResearchSummary> {
  const res = await apiClient.get<ResearchSummary>("/research/summary");
  return res.data;
}

/** Downloads a CSV through the API client so the login token is sent. */
export async function downloadResearchCsv(path: string, filename: string): Promise<void> {
  const res = await apiClient.get(path, { responseType: "blob" });
  const url = window.URL.createObjectURL(res.data as Blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}