import { apiClient } from "./client";
import type { Drug } from "../types/drug";

export async function listDrugs(params?: {
  q?: string;
  skip?: number;
  limit?: number;
}) {
  return (await apiClient.get<Drug[]>("/drugs/", { params })).data;
}