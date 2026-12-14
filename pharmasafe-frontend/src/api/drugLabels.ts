import { apiClient } from "./client";

export interface LabelSection {
  code: string;
  title: string;
  text: string;
}

export interface LabelInfo {
  title: string;
  label_type: string;
  match_method: string;
  version: number;
  effective_date: string | null;
  retrieved_at: string;
  source: string;
  url: string;
  sections: LabelSection[];
}

export interface IngredientLabel {
  name: string;
  drug_id: number | null;
  approximate_name_match: boolean;
  label: LabelInfo | null;
}

export interface MedicationLabels {
  medication_id: number;
  medication_name: string;
  is_combination: boolean;
  disclaimer: string;
  ingredients: IngredientLabel[];
}

export async function getMedicationLabels(medicationId: number) {
  return (await apiClient.get<MedicationLabels>(`/drug-labels/medication/${medicationId}`)).data;
}
