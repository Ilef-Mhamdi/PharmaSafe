import { apiClient } from "./client";
import type { Prescription, PrescriptionItem } from "../types";

export async function listPrescriptions(patientId: number) {
  return (await apiClient.get<Prescription[]>("/prescriptions/", { params: { patient_id: patientId } })).data;
}
export async function createPrescription(payload: {
  patient_id: number;
  prescriber_name?: string | null;
  issued_date?: string | null;
}) {
  return (await apiClient.post<Prescription>("/prescriptions/", payload)).data;
}
export async function addPrescriptionItem(
  prescriptionId: number,
  payload: {
    medication_id: number;
    dose?: string | null;
    frequency?: string | null;
    duration?: string | null;
    route?: string | null;
    raw_text?: string | null;
  }
) {
  return (await apiClient.post<PrescriptionItem>(`/prescriptions/${prescriptionId}/items`, payload)).data;
}
export async function confirmPrescription(prescriptionId: number) {
  return (await apiClient.patch<Prescription>(`/prescriptions/${prescriptionId}`, { status: "confirmed" })).data;
}