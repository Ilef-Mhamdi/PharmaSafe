import axios from "axios";
import { apiClient } from "./client";
import type {
  DrugSearchResult,
  GraphSeverity,
  NeighboursResult,
  ProfileResult,
  RelationResult,
} from "../types/graph";

export async function searchGraphDrugs(q: string, limit = 20): Promise<DrugSearchResult> {
  const res = await apiClient.get<DrugSearchResult>("/graph/drugs/search", { params: { q, limit } });
  return res.data;
}

export async function getNeighbours(
  rxcui: string,
  severities: GraphSeverity[],
  limit: number,
): Promise<NeighboursResult> {
  // The API expects ?severity=major&severity=moderate (no brackets), so build the query by hand.
  const params = new URLSearchParams();
  severities.forEach((severity) => params.append("severity", severity));
  params.set("limit", String(limit));
  const res = await apiClient.get<NeighboursResult>(
    `/graph/drugs/${encodeURIComponent(rxcui)}/neighbours`,
    { params },
  );
  return res.data;
}

export async function getProfile(rxcui: string): Promise<ProfileResult> {
  const res = await apiClient.get<ProfileResult>(`/graph/drugs/${encodeURIComponent(rxcui)}/profile`);
  return res.data;
}

export async function getRelation(a: string, b: string): Promise<RelationResult> {
  const res = await apiClient.get<RelationResult>("/graph/relation", { params: { a, b } });
  return res.data;
}

/** Turns an API / network error into a message the user can read. */
export function graphErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError<{ detail?: unknown }>(err)) {
    if (!err.response) return "Cannot reach the server. Is the backend running?";
    if (err.response.status === 503) {
      return "The knowledge graph is not available right now. Ask an administrator to check it.";
    }
    const detail = err.response.data?.detail;
    if (typeof detail === "string") return detail;
  }
  return fallback;
}