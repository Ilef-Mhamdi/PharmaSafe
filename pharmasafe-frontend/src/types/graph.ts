// Types for the knowledge graph API (/graph/...). They mirror app/schemas/graph.py in the backend.

export type GraphSeverity = "major" | "moderate" | "minor" | "unknown";

export interface GraphDrug {
  rxcui: string;
  name: string;
}

export interface DrugSearchItem extends GraphDrug {
  matched_brands: string[];
}

export interface DrugSearchResult {
  query: string;
  results: DrugSearchItem[];
  note: string;
}

export interface Neighbour extends GraphDrug {
  severity: GraphSeverity;
  severity_text: string;
  source: string;
  source_rows: number | null;
}

export interface NeighboursResult {
  drug: GraphDrug;
  severities_shown: GraphSeverity[];
  counts_by_severity: Record<GraphSeverity, number>;
  matching: number;
  shown: number;
  truncated: boolean;
  neighbours: Neighbour[];
  note: string;
}

export interface BrandInfo {
  display_name: string;
  name: string;
  source: string;
}

export interface ClassInfo {
  class_id: string;
  name: string;
  class_type: string | null;
  source: string;
}

export interface ProfileResult {
  drug: GraphDrug;
  brands: BrandInfo[];
  classes: ClassInfo[];
  counts_by_severity: Record<GraphSeverity, number>;
  note: string;
}

export interface DirectInteraction {
  severity: GraphSeverity;
  severity_text: string;
  source: string;
  source_rows: number | null;
}

export interface RelationResult {
  drug_a: GraphDrug;
  drug_b: GraphDrug;
  direct_interaction: DirectInteraction | null;
  shared_classes: ClassInfo[];
  message: string;
  note: string;
}