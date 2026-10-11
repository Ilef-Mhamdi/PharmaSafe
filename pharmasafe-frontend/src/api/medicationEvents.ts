import { apiClient } from "./client";
import type { MedicationEvent, MedicationEventType } from "../types";

export async function listMedicationEvents(patientId: number) {
  return (await apiClient.get<MedicationEvent[]>("/medication-events/", { params: { patient_id: patientId } })).data;
}
export async function createMedicationEvent(payload: {
  patient_id: number;
  medication_id: number;
  event_type: MedicationEventType;
  event_date: string;
  dose?: string | null;
  notes?: string | null;
}) {
  return (await apiClient.post<MedicationEvent>("/medication-events/", payload)).data;
}