import { apiClient } from "./client";
import type { SafetyCheckResult } from "../types";

export async function runSafetyCheck(patientId: number) {
  return (await apiClient.post<SafetyCheckResult>("/safety/check", { patient_id: patientId })).data;
}