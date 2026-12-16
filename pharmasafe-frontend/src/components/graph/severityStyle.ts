import type { GraphSeverity } from "../../types/graph";

// Colour AND line style differ, so severity is never shown by colour alone.
export const SEVERITY_COLOR: Record<GraphSeverity, string> = {
  major: "#b91c1c",
  moderate: "#d97706",
  minor: "#0e7490",
  unknown: "#64748b",
};

export const SEVERITY_LINE: Record<GraphSeverity, "solid" | "dashed" | "dotted"> = {
  major: "solid",
  moderate: "solid",
  minor: "dashed",
  unknown: "dotted",
};

export const SEVERITY_WIDTH: Record<GraphSeverity, number> = {
  major: 4,
  moderate: 3,
  minor: 2,
  unknown: 2,
};