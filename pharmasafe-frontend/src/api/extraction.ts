import { apiClient } from "./client";
import type { ExtractResult } from "../types/extraction";

export async function extractMedications(text: string): Promise<ExtractResult> {
  const res = await apiClient.post<ExtractResult>("/extraction/medications", { text });
  return res.data;
}