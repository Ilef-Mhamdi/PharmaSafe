import cytoscape, { type Core, type NodeSingular } from "cytoscape";
import { useEffect, useRef } from "react";
import type { GraphDrug, GraphSeverity, Neighbour } from "../../types/graph";
import { SEVERITY_COLOR, SEVERITY_LINE, SEVERITY_WIDTH } from "./severityStyle";

const SEVERITIES = Object.keys(SEVERITY_COLOR) as GraphSeverity[];

interface NeighbourGraphProps {
  center: GraphDrug;
  neighbours: Neighbour[];
  pickedRxcui: string | null;
  onPick: (neighbour: Neighbour) => void;
}

/** One drug in the centre, its listed interaction partners around it. Everything is drawn in the browser. */
export function NeighbourGraph({ center, neighbours, pickedRxcui, onPick }: NeighbourGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const onPickRef = useRef(onPick);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const byId = new Map(neighbours.map((n) => [n.rxcui, n]));

    const cy = cytoscape({
      container,
      elements: [
        { data: { id: center.rxcui, label: center.name, kind: "center", level: 2 } },
        ...neighbours.map((n) => ({
          data: { id: n.rxcui, label: n.name, kind: "neighbour", level: 1, severity: n.severity },
        })),
        ...neighbours.map((n) => ({
          data: { id: `edge-${n.rxcui}`, source: center.rxcui, target: n.rxcui, severity: n.severity },
        })),
      ],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "font-size": 11,
            color: "#1f2937",
            "text-valign": "bottom",
            "text-margin-y": 4,
            "text-wrap": "wrap",
            "text-max-width": "90px",
            "background-color": "#ffffff",
            "border-width": 2,
            "border-color": "#64748b",
            width: 22,
            height: 22,
          },
        },
        {
          selector: "node[kind = 'center']",
          style: {
            "background-color": "#3f6212",
            "border-color": "#3f6212",
            width: 40,
            height: 40,
            "font-size": 13,
            "font-weight": "bold",
          },
        },
        { selector: "edge", style: { "curve-style": "straight", opacity: 0.85 } },
        ...SEVERITIES.flatMap((s) => [
          { selector: `node[severity = '${s}']`, style: { "border-color": SEVERITY_COLOR[s] } },
          {
            selector: `edge[severity = '${s}']`,
            style: {
              "line-color": SEVERITY_COLOR[s],
              width: SEVERITY_WIDTH[s],
              "line-style": SEVERITY_LINE[s],
            },
          },
        ]),
        { selector: "node.picked", style: { "border-width": 5, "background-color": "#fef3c7" } },
      ],
      layout: {
        name: "concentric",
        concentric: (node: NodeSingular) => node.data("level") as number,
        levelWidth: () => 1,
        minNodeSpacing: 28,
        padding: 24,
        animate: false,
      },
      wheelSensitivity: 0.3,
      minZoom: 0.2,
      maxZoom: 3,
    });

    cy.on("tap", "node[kind = 'neighbour']", (event) => {
      const neighbour = byId.get((event.target as NodeSingular).id());
      if (neighbour) onPickRef.current(neighbour);
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [center, neighbours]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().removeClass("picked");
    if (pickedRxcui) cy.getElementById(pickedRxcui).addClass("picked");
  }, [pickedRxcui, center, neighbours]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={`Graph of ${center.name} and ${neighbours.length} partners with a listed potential interaction. The same information is in the table below.`}
      className="h-[520px] w-full rounded-xl border border-matcha-200 bg-white"
    />
  );
}