import { apiClient } from "./client";

export interface ReactionCount {
  term: string;
  report_count: number | null;
}

export interface IngredientReactions {
  name: string;
  drug_id: number | null;
  approximate_name_match: boolean;
  source: string | null;
  retrieved_at: string | null;
  query_note: string | null;
  reactions: ReactionCount[];
}

export interface MedicationReactions {
  medication_id: number;
  medication_name: string;
  ingredients: IngredientReactions[];
}

export interface ReportedNotice {
  statement: string;
  limits: string[];
  evidence_type: string;
}

export interface MedicationReactionsView extends ReportedNotice {
  medication: MedicationReactions;
}

export interface PatientReactionsView extends ReportedNotice {
  patient_id: number;
  medications: MedicationReactions[];
}

export async function getMedicationReactions(medicationId: number) {
  return (await apiClient.get<MedicationReactionsView>(`/adverse-events/medication/${medicationId}`)).data;
}

export async function getPatientReactions(patientId: number) {
  return (await apiClient.get<PatientReactionsView>(`/patients/${patientId}/adverse-events`)).data;
}
