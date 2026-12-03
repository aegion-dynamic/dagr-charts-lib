import { describe, expect, it } from "vitest";

import { binItems, defaultTransitions, layoutFlow, parseStages, parseTransitions } from "./flow";

const rows = [
  { id: "A-1", stage: "Draft" },
  { id: "A-2", stage: "Review" },
  { id: "A-3", stage: "Review" },
  { id: "A-4", stage: "Archived" },
  { id: "A-5", stage: "Published" },
];

describe("parseStages", () => {
  it("reads names and objects, stacking stages that share a column", () => {
    const s = parseStages(["Draft", "Review", { name: "Published", tone: "good" }, { name: "Rejected", column: 2, tone: "critical" }]);
    expect(s?.map((x) => [x.name, x.column, x.tone])).toEqual([
      ["Draft", 0, "neutral"],
      ["Review", 1, "neutral"],
      ["Published", 2, "good"],
      ["Rejected", 2, "critical"],
    ]);
  });
  it("rejects duplicates and junk", () => {
    expect(parseStages(["A", "A"])).toBeNull();
    expect(parseStages([{}])).toBeNull();
    expect(parseStages([])).toBeNull();
  });
});

describe("binItems", () => {
  it("bins rows into declared stages, keeping empty ones and reporting the rest", () => {
    const out = binItems(rows, "stage", "id", undefined, parseStages(["Draft", "Review", "Approved", "Published"]));
    expect(out.bins.map((b) => [b.name, b.items.map((i) => i.label)])).toEqual([
      ["Draft", ["A-1"]],
      ["Review", ["A-2", "A-3"]],
      ["Approved", []],
      ["Published", ["A-5"]],
    ]);
    expect(out.unmapped).toEqual([{ stage: "Archived", items: [expect.objectContaining({ label: "A-4" })] }]);
    expect(out.total).toBe(5);
  });
  it("takes stages in order of first appearance when none are declared", () => {
    const out = binItems(rows, "stage", undefined, undefined, null);
    expect(out.bins.map((b) => [b.name, b.items.length, b.column])).toEqual([
      ["Draft", 1, 0],
      ["Review", 2, 1],
      ["Archived", 1, 2],
      ["Published", 1, 3],
    ]);
    expect(out.bins[0].items[0].label).toBe("Item 1");
  });
});

describe("transitions and layout", () => {
  const stages = parseStages(["Draft", "Review", { name: "Published", tone: "good" }, { name: "Rejected", column: 2 }])!;
  it("chains each column to the next by default", () => {
    expect(defaultTransitions(stages).map((t) => `${t.from}>${t.to}`)).toEqual(["Draft>Review", "Review>Published", "Review>Rejected"]);
  });
  it("drops transitions to unknown stages and self loops", () => {
    expect(parseTransitions([{ from: "Draft", to: "Nope" }, { from: "Draft", to: "Draft" }, { from: "Review", to: "Draft", label: "rework" }], stages)).toEqual([
      { from: "Review", to: "Draft", label: "rework" },
    ]);
  });
  it("classifies forward, skip and back edges and leaves room for their arcs", () => {
    const t = [
      { from: "Draft", to: "Review" },
      { from: "Draft", to: "Published" },
      { from: "Review", to: "Draft" },
    ];
    const l = layoutFlow(stages, t, { nodeW: 100, nodeH: 60, gapX: 40, gapY: 10 });
    expect(l.edges.map((e) => e.kind)).toEqual(["forward", "skip", "back"]);
    expect(l.width).toBe(3 * 100 + 2 * 40);
    // Two stacked stages in the last column; the single stages are centred against them.
    const pub = l.nodes.get("Published")!;
    const rej = l.nodes.get("Rejected")!;
    const draft = l.nodes.get("Draft")!;
    expect(rej.y - pub.y).toBe(70);
    expect(draft.y + 30).toBe((pub.y + rej.y + 60) / 2);
    expect(pub.y).toBeGreaterThan(0);
    expect(l.height).toBeGreaterThan(rej.y + 60);
  });
});
