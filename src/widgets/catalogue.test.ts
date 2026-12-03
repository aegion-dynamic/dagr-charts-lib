import { describe, expect, it } from "vitest";
import { catalogue, dataFamilies, encodingRoles, filterFamilies, ratioFamilies, requiredEncoding, widgetEntry, widgetFamilies } from "./catalogue";

/**
 * Frozen copies of the tables dagr-template shipped before it read this catalogue
 * (frontend/src/lib/enterprise/{model.ts,validate/cross.ts}, cloud-functions/dagr_bootstrap/{model.py,validate.py}
 * at 3b64255). The catalogue must reproduce them exactly.
 */
const KNOWN = [
  "kpi", "chart.line", "chart.bar", "chart.area", "chart.pie", "table",
  "chart.scatter", "chart.heatmap", "chart.waterfall", "chart.funnel", "chart.treemap",
  "filter.select", "filter.dateRange", "filter.orgUnit", "text.markdown", "container", "pin",
  "gauge", "stat.strip", "chart.flow", "table.events",
];
const ROLES: Record<string, Record<string, string[]>> = {
  kpi: { value: ["measure"], x: ["time", "dimension"] },
  "chart.line": { x: ["time", "dimension"], y: ["measure"], series: ["dimension"] },
  "chart.area": { x: ["time", "dimension"], y: ["measure"], series: ["dimension"] },
  "chart.bar": { x: ["dimension", "time"], y: ["measure"], series: ["dimension"] },
  "chart.pie": { category: ["dimension"], value: ["measure"] },
  "chart.scatter": { x: ["measure"], y: ["measure"], size: ["measure"], series: ["dimension"], label: ["dimension", "id"] },
  "chart.heatmap": { x: ["time", "dimension"], y: ["dimension", "id", "time"], value: ["measure"] },
  "chart.waterfall": { category: ["dimension"], value: ["measure"] },
  "chart.funnel": { category: ["dimension"], value: ["measure"] },
  "chart.treemap": { category: ["dimension", "id"], series: ["dimension"], value: ["measure"] },
  gauge: { value: ["measure"] },
  "stat.strip": { category: ["dimension"], value: ["measure"] },
  "chart.flow": { category: ["dimension"], label: ["dimension", "id"] },
  "table.events": { time: ["time", "dimension"], severity: ["dimension"], message: ["dimension", "id"], source: ["dimension", "id"] },
};
const REQUIRED: Record<string, string[][]> = {
  "chart.scatter": [["x"], ["y"]],
  "chart.heatmap": [["x"], ["y"], ["value", "color"]],
  "chart.waterfall": [["category", "x"], ["value", "y"]],
  "chart.funnel": [["category", "x"], ["value", "y"]],
  "chart.treemap": [["category", "label"], ["value", "size"]],
  gauge: [["value"]],
  "stat.strip": [["category", "x"], ["value", "y"]],
  "chart.flow": [["category", "x"]],
  "table.events": [["time", "x"], ["severity"], ["message", "label"]],
};
const sets = (o: Record<string, Record<string, Set<string>>>) =>
  Object.fromEntries(Object.entries(o).map(([f, r]) => [f, Object.fromEntries(Object.entries(r).map(([c, s]) => [c, [...s].sort()]))]));
const sorted = (o: Record<string, Record<string, string[]>>) =>
  Object.fromEntries(Object.entries(o).map(([f, r]) => [f, Object.fromEntries(Object.entries(r).map(([c, s]) => [c, [...s].sort()]))]));

describe("widget catalogue", () => {
  it("reproduces the families, filter and ratio sets", () => {
    expect([...widgetFamilies()].sort()).toEqual([...KNOWN].sort());
    expect([...filterFamilies()].sort()).toEqual(["filter.dateRange", "filter.orgUnit", "filter.select"]);
    expect([...ratioFamilies()].sort()).toEqual(["chart.bar", "chart.heatmap", "chart.scatter", "kpi"]);
    expect([...dataFamilies()].sort()).toEqual(
      [...new Set(["kpi", "chart.line", "chart.bar", "chart.area", "chart.pie", "table", "filter.select", ...Object.keys(REQUIRED)])].sort(),
    );
  });

  it("reproduces ENCODING_ROLES and REQUIRED_ENCODING", () => {
    expect(sets(encodingRoles())).toEqual(sorted(ROLES));
    expect(requiredEncoding()).toEqual(REQUIRED);
  });

  it("looks entries up by type or family", () => {
    expect(widgetEntry("chart.flow@1")?.component).toBe("ProcessFlowWidget");
    expect(widgetEntry("table.events")?.chartKind).toBe("events");
    expect(widgetEntry("nope@1")).toBeUndefined();
  });

  it("validator roles are a subset of what the builder offers", () => {
    for (const w of catalogue.widgets) {
      for (const [ch, roles] of Object.entries(w.validation.encodingRoles ?? {})) {
        const meta = w.channels?.find((c) => c.name === ch);
        if (!meta || meta.kind === "measure") continue;
        for (const r of meta.roles) expect(roles, `${w.family}.${ch}`).toContain(r);
      }
    }
  });
});
