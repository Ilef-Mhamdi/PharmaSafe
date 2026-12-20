import { apiClient } from "./client";

export interface PillMatch {
  reference_id: number;
  ndc11: string;
  part: number;
  product_code: string;
  name: string;
  rxcui: string | null;
  rxnorm_name: string | null;
  /** Cosine similarity of image vectors. Not a probability, not a confidence. */
  similarity: number;
  image_url: string;
}

export interface PillSearchView {
  statement: string;
  limits: string[];
  evidence_type: string;
  method: string;
  model: string;
  status: "ok" | "no_reference_base";
  localized: boolean;
  localization_note: string | null;
  reference_count: number;
  matches: PillMatch[];
}

export interface PillRecognitionStatus {
  model: string;
  reference_count: number;
  source: string;
}

export async function getPillRecognitionStatus() {
  return (await apiClient.get<PillRecognitionStatus>("/pill-recognition/status")).data;
}

export async function searchPillPhoto(file: File, k = 5) {
  const form = new FormData();
  form.append("file", file); // the field name must be "file" (matches the backend)
  const res = await apiClient.post<PillSearchView>("/pill-recognition/search", form, {
    params: { k },
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120000, // the first search also loads the image model
  });
  return res.data;
}

/** Reference images need the login token, so they are fetched as a blob instead of a plain <img src>. */
export async function fetchReferenceImage(url: string) {
  return (await apiClient.get<Blob>(url, { responseType: "blob" })).data;
}
