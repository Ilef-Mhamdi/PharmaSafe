import { apiClient } from "./client";
import type { Patient } from "../types";

export async function listPatients(params?: { skip?: number; limit?: number }) {
  return (await apiClient.get<Patient[]>("/patients/", { params })).data;
}
export async function getPatient(id: number) {
  return (await apiClient.get<Patient>(`/patients/${id}`)).data;
}
export async function createPatient(payload: {
  first_name: string;
  last_name: string;
  date_of_birth?: string | null;
  sex?: string | null;
}) {
  return (await apiClient.post<Patient>("/patients/", payload)).data;
}