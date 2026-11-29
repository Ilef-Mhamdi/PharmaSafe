export type ExtractionConfidence = "high" | "medium" | "low";

export interface ExtractedMedication {
  source_text: string;
  name: string;
  strength: string | null;
  dose: string | null;
  frequency: string | null;
  duration: string | null;
  route: string | null;
  grounded: boolean;
  match_type: "exact" | "approximate" | "none" | "unavailable" | "empty";
  recognised_as: string[];
  confidence: ExtractionConfidence;
  needs_review: boolean;
  line: string;
  warning: string | null;
}

export interface ExtractResult {
  medications: ExtractedMedication[];
  model: string;
  warnings: string[];
  limitations: string[];
}

// Result of reading a prescription photo. The transcript is a draft made by a vision model.
export interface ImageExtractResult extends ExtractResult {
  transcript: string;
  source: "image";
}