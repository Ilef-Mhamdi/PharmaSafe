import type { CheckedDrug, InteractionAlert } from "./index";

export type ReconcileStatus = "continued" | "dose_changed" | "omitted" | "added";

export interface ReconcileItem {
  status: ReconcileStatus;
  drug: CheckedDrug;
  text_a: string | null;
  text_b: string | null;
  needs_review: boolean;
  note: string | null;
}

export interface ReconcileUnresolved {
  text: string;
  list: "A" | "B";
  reason: string;
}

export interface ReconcileResult {
  label_a: string;
  label_b: string;
  items: ReconcileItem[];
  unresolved: ReconcileUnresolved[];
  interactions_in_b: InteractionAlert[];
  summary: Record<string, number>;
  limitations: string[];
}

export interface CurrentListResult {
  patient_id: number;
  lines: { medication_id: number; text: string }[];
}