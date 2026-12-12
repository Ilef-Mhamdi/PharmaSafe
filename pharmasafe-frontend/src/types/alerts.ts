export type AlertStatus = "open" | "reviewed" | "dismissed";

export interface SavedAlert {
  id: number;
  patient_id: number;
  analysis_result_id: number | null;
  alert_type: "interaction" | "allergy" | "duplicate" | "omission";
  severity: string;
  message: string;
  origin: string;
  status: AlertStatus;
  reviewed_by: number | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AnalysisSummary {
  id: number;
  patient_id: number;
  analysis_type: "safety_check" | "reconciliation";
  created_by: number | null;
  alert_count: number;
  created_at: string;
}
