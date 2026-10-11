import { apiClient } from "./client";
import type { Allergy, AllergySeverity } from "../types";

export async function listAllergies(patientId: number) {
  return (await apiClient.get<Allergy[]>("/allergies/", { params: { patient_id: patientId } })).data;
}
export async function createAllergy(payload: {
  patient_id: number;
  substance: string;
  reaction_description?: string | null;
  severity?: AllergySeverity;
}) {
  return (await apiClient.post<Allergy>("/allergies/", payload)).data;
}