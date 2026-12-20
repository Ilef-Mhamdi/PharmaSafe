import { apiClient } from "./client";

export type SimilarCaseVariant = "ingredients" | "ingredients_classes";

export interface SimilarCase {
  case_patient_id: number;
  sex: string | null;
  age_years: number | null;
  /** Cosine similarity in [0, 1]. Not a probability, not a confidence. */
  similarity: number;
  shared_ingredients: string[];
  only_in_case: string[];
  only_in_patient: string[];
  shared_classes: string[];
  computed_at: string;
}

export interface SimilarCasesView {
  statement: string;
  limits: string[];
  evidence_type: string;
  method: string;
  patient_id: number;
  variant: SimilarCaseVariant;
  vocabulary_version: number | null;
  status: "ok" | "no_case_base" | "empty_profile";
  query_ingredients: string[];
  not_in_vocabulary: string[];
  ingredients_without_rxnorm_link: number;
  matches: SimilarCase[];
}

export async function getSimilarCases(patientId: number, variant: SimilarCaseVariant, k = 5) {
  return (
    await apiClient.get<SimilarCasesView>(`/patients/${patientId}/similar-cases`, { params: { variant, k } })
  ).data;
}
