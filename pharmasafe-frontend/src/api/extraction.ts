import { apiClient } from "./client";
import type { ExtractResult, ImageExtractResult } from "../types/extraction";

export async function extractMedications(text: string): Promise<ExtractResult> {
  const res = await apiClient.post<ExtractResult>("/extraction/medications", { text });
  return res.data;
}

// Sends a prescription photo (JPEG or PNG) to the backend. The server reads it with a vision model.
export async function extractFromImage(file: File): Promise<ImageExtractResult> {
  const form = new FormData();
  form.append("file", file); // the field name must be "file" (matches the backend)
  const res = await apiClient.post<ImageExtractResult>("/extraction/image", form, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 150000, // the vision call can take a while
  });
  return res.data;
}