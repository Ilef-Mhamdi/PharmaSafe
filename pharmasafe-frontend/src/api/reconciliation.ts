import { apiClient } from "./client";
import type { CurrentListResult, ReconcileResult } from "../types/reconciliation";

export async function compareLists(params: {
  listA: string[];
  listB: string[];
  labelA: string;
  labelB: string;
  patientId: number;
}): Promise<ReconcileResult> {
  const res = await apiClient.post<ReconcileResult>("/reconciliation/compare", {
    patient_id: params.patientId,
    label_a: params.labelA,
    label_b: params.labelB,
    list_a: params.listA.map((text) => ({ text })),
    list_b: params.listB.map((text) => ({ text })),
  });
  return res.data;
}

export async function getCurrentList(patientId: number): Promise<CurrentListResult> {
  const res = await apiClient.get<CurrentListResult>(`/reconciliation/patients/${patientId}/current-list`);
  return res.data;
}
