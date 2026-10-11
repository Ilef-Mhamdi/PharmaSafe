export interface Patient {
  id: number;
  first_name: string;
  last_name: string;
  date_of_birth: string | null;
  sex: string | null;
  created_at: string;
  updated_at: string;
}

export interface Medication {
  id: number;
  name: string;
  strength: string | null;
  form: string | null;
  normalized_name: string | null;
  rxnorm_code: string | null;
  source: string;
  confidence: number | null;
  created_at: string;
  updated_at: string;
}

export type PrescriptionStatus = "draft" | "confirmed";

export interface PrescriptionItem {
  id: number;
  prescription_id: number;
  medication_id: number;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  route: string | null;
  raw_text: string | null;
  confidence: number | null;
}

export interface Prescription {
  id: number;
  patient_id: number;
  prescriber_name: string | null;
  issued_date: string | null;
  status: PrescriptionStatus;
  source: string;
  created_at: string;
  updated_at: string;
  items: PrescriptionItem[];
}

export type MedicationEventType = "started" | "stopped" | "dose_changed" | "adverse_reaction";

export interface MedicationEvent {
  id: number;
  patient_id: number;
  medication_id: number;
  event_type: MedicationEventType;
  event_date: string;
  dose: string | null;
  notes: string | null;
  source: string;
  confidence: number | null;
  created_at: string;
}

export type AllergySeverity = "mild" | "moderate" | "severe" | "unknown";

export interface Allergy {
  id: number;
  patient_id: number;
  substance: string;
  reaction_description: string | null;
  severity: AllergySeverity;
  source: string;
  created_at: string;
}

export type UserRole = "pharmacist" | "researcher" | "administrator";

export interface Session {
  name: string;
  email: string;
  role: UserRole;
}