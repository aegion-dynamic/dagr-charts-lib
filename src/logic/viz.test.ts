import { describe, expect, it } from "vitest";

import {
  bullet,
  funnelSteps,
  heatBucket,
  heatGrid,
  heatKey,
  niceDomain,
  parseSteps,
  ratioRows,
  ragStatus,
  sortByTotal,
  sparkPath,
  sparkSeries,
  stackPercent,
  statusFromText,
  stepsToRows,
  treemapNodes,
  waterfallSteps,
} from "./viz";

describe("waterfallSteps", () => {
  it("walks changes from an opening total to a closing total", () => {
    const rows = [
      { step: "Revenue", v: 100 },
      { step: "Direct cost", v: -60 },
      { step: "Overheads", v: -15 },
      { step: "Other income", v: 5 },
      { step: "Contribution", v: null },
    ];
    const s = waterfallSteps(rows, "step", "v", ["Revenue", "Contribution"]);
    expect(s.map((x) => x.kind)).toEqual(["total", "decrease", "decrease", "increase", "total"]);
    expect(s[1].range).toEqual([40, 100]);
    expect(s[2].range).toEqual([25, 40]);
    expect(s[3].range).toEqual([25, 30]);
    // A total with no value takes the running level.
    expect(s[4]).toMatchObject({ value: 30, range: [0, 30] });
  });

  it("crosses zero without a hidden base", () => {
    const s = waterfallSteps([{ c: "a", v: 10 }, { c: "b", v: -25 }], "c", "v");
    expect(s[0].range).toEqual([0, 10]);
    expect(s[1].range).toEqual([-15, 10]);
    expect(s[1].end).toBe(-15);
  });

  it("uses a total's own value and continues from it", () => {
    const s = waterfallSteps([{ c: "Open", v: 50 }, { c: "x", v: 5 }, { c: "Restated", v: 40 }, { c: "y", v: 2 }], "c", "v", ["Open", "Restated"]);
    expect(s[3].range).toEqual([40, 42]);
  });
});

describe("funnelSteps", () => {
  it("computes widths and conversions in query order", () => {
    const s = funnelSteps(
      [
        { stage: "Enquiry", n: 200 },
        { stage: "Qualified", n: 80 },
        { stage: "Tendered", n: 40 },
        { stage: "Won", n: 10 },
      ],
      "stage",
      "n",
    );
    expect(s.map((x) => x.width)).toEqual([1, 0.4, 0.2, 0.05]);
    expect(s[0].fromPrevious).toBeNull();
    expect(s[1].fromPrevious).toBeCloseTo(0.4);
    expect(s[3].fromPrevious).toBeCloseTo(0.25);
    expect(s[3].fromFirst).toBeCloseTo(0.05);
  });

  it("sums duplicate stages and keeps first-seen order", () => {
    const s = funnelSteps(
      [
        { stage: "A", n: 5 },
        { stage: "B", n: 2 },
        { stage: "A", n: 5 },
      ],
      "stage",
      "n",
    );
    expect(s.map((x) => [x.category, x.value])).toEqual([
      ["A", 10],
      ["B", 2],
    ]);
  });
});

describe("heatBucket", () => {
  it("maps a sequential domain to steps 1..7", () => {
    const d = { min: 0, max: 0.07 };
    expect(heatBucket(0, d)).toEqual({ kind: "seq", step: 1 });
    expect(heatBucket(0.07, d)).toEqual({ kind: "seq", step: 7 });
    expect(heatBucket(0.035, d)).toEqual({ kind: "seq", step: 4 });
    expect(heatBucket(null, d)).toEqual({ kind: "none" });
  });

  it("scales each diverging arm to its own extreme", () => {
    const d = { min: -10, max: 40 };
    expect(heatBucket(0, d, "diverging")).toEqual({ kind: "mid" });
    expect(heatBucket(-10, d, "diverging")).toEqual({ kind: "neg", step: 4 });
    expect(heatBucket(40, d, "diverging")).toEqual({ kind: "pos", step: 4 });
    expect(heatBucket(10, d, "diverging")).toEqual({ kind: "pos", step: 1 });
    expect(heatBucket(1.05, { min: 0.8, max: 1.2 }, "diverging", 1)).toEqual({ kind: "pos", step: 2 });
  });
});

describe("heatGrid", () => {
  it("pivots long rows, sorts x and sums duplicates", () => {
    const g = heatGrid(
      [
        { m: "2026-02-01", p: "P07", v: 0.05 },
        { m: "2026-01-01", p: "P07", v: 0.015 },
        { m: "2026-01-01", p: "P01", v: 0.01 },
        { m: "2026-01-01", p: "P01", v: 0.01 },
      ],
      "m",
      "p",
      "v",
    );
    expect(g.xs).toEqual(["2026-01-01", "2026-02-01"]);
    expect(g.ys).toEqual(["P07", "P01"]);
    expect(g.cells.get(heatKey("P01", "2026-01-01"))).toBeCloseTo(0.02);
    expect(g.max).toBeCloseTo(0.05);
  });
});

describe("treemapNodes", () => {
  const rows = [
    { channel: "Retail", brand: "A", s: 50 },
    { channel: "Retail", brand: "B", s: 30 },
    { channel: "HoReCa", brand: "A", s: 40 },
    { channel: "HoReCa", brand: "C", s: -5 },
  ];
  it("groups by parent, largest first, dropping non-positive areas", () => {
    const t = treemapNodes(rows, "brand", "s", "channel");
    expect(t.map((g) => [g.name, g.value])).toEqual([
      ["Retail", 80],
      ["HoReCa", 40],
    ]);
    expect(t[1].children?.map((c) => c.name)).toEqual(["A"]);
  });
  it("folds groups past the limit into Other", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ g: `G${i}`, c: "x", v: 10 - i }));
    const t = treemapNodes(many, "c", "v", "g", 4);
    expect(t.map((g) => g.name)).toEqual(["G0", "G1", "G2", "Other"]);
    expect(t[3].value).toBe(7 + 6 + 5 + 4 + 3 + 2 + 1);
  });
  it("returns a flat list without a parent", () => {
    expect(treemapNodes(rows, "brand", "s").map((n) => [n.name, n.value])).toEqual([
      ["A", 90],
      ["B", 30],
    ]);
  });
});

describe("stacked bars", () => {
  it("rescales a row to shares", () => {
    const [r] = stackPercent([{ x: "a", p: 30, q: 10 }], ["p", "q"]);
    expect(r.p).toBeCloseTo(0.75);
    expect(r.q).toBeCloseTo(0.25);
  });
  it("sorts rows by total", () => {
    const rows = sortByTotal(
      [
        { x: "a", p: 1, q: 1 },
        { x: "b", p: 5, q: 0 },
      ],
      ["p", "q"],
    );
    expect(rows.map((r) => r.x)).toEqual(["b", "a"]);
  });
});

describe("KPI sparkline and bullet", () => {
  it("sorts by x and takes the last point as the value", () => {
    const s = sparkSeries(
      [
        { m: "2026-03-01", v: 3 },
        { m: "2026-01-01", v: 1 },
        { m: "2026-02-01", v: null },
      ],
      "m",
      "v",
    );
    expect(s.points.map((p) => p.v)).toEqual([1, 3]);
    expect(s.last).toBe(3);
  });
  it("draws a polyline inside the box", () => {
    expect(sparkPath([0, 10], 100, 20)).toBe("2.0,18.0 98.0,2.0");
    expect(sparkPath([], 100, 20)).toBe("");
  });
  it("places value and target on a shared track", () => {
    expect(bullet(80, 100)).toEqual({ valueAt: 80 / 120, targetAt: 100 / 120, met: false });
    expect(bullet(0.03, 0.05, false).met).toBe(true);
  });
});

describe("status", () => {
  it("applies thresholds in both directions", () => {
    expect(ragStatus(0.97, { good: 0.95, bad: 0.85 })).toBe("good");
    expect(ragStatus(0.9, { good: 0.95, bad: 0.85 })).toBe("warning");
    expect(ragStatus(0.8, { good: 0.95, bad: 0.85 })).toBe("critical");
    expect(ragStatus(0.01, { good: 0.02, bad: 0.05, upIsGood: false })).toBe("good");
    expect(ragStatus(0.06, { good: 0.02, bad: 0.05, upIsGood: false })).toBe("critical");
    expect(ragStatus("x", { good: 1, bad: 0 })).toBeNull();
  });
  it("reads status words and honours a map", () => {
    expect(statusFromText("Green")).toBe("good");
    expect(statusFromText("Amber")).toBe("warning");
    expect(statusFromText("High")).toBe("critical");
    expect(statusFromText("Low")).toBe("good");
    expect(statusFromText("High", { High: "good" })).toBe("good");
    expect(statusFromText("Unknown")).toBeNull();
  });
});

describe("wide steps and ratios", () => {
  it("parses steps and sums wide rows in step order", () => {
    const steps = parseSteps([
      { label: "Revenue", column: "rev", total: true },
      { label: "Materials", column: "mat", negate: true },
      "other",
      { label: "EBITDA", total: true },
    ]);
    expect(steps?.map((s) => s.label)).toEqual(["Revenue", "Materials", "other", "EBITDA"]);
    const rows = stepsToRows(
      [
        { rev: 100, mat: 40, other: 5 },
        { rev: 50, mat: 20, other: null },
      ],
      steps!,
    );
    expect(rows).toEqual([
      { step: "Revenue", value: 150 },
      { step: "Materials", value: -60 },
      { step: "other", value: 5 },
      { step: "EBITDA", value: null },
    ]);
    const bridge = waterfallSteps(rows, "step", "value", ["Revenue", "EBITDA"]);
    expect(bridge.at(-1)).toMatchObject({ kind: "total", value: 95 });
    expect(parseSteps("nope")).toBeNull();
  });

  it("divides summed parts per group", () => {
    const r = ratioRows(
      [
        { plant: "P07", m: "2026-03", failed: 3, tested: 50 },
        { plant: "P07", m: "2026-03", failed: 1, tested: 50 },
        { plant: "P01", m: "2026-03", failed: 0, tested: 0 },
      ],
      ["plant", "m"],
      "failed",
      "tested",
      "rate",
    );
    expect(r[0]).toMatchObject({ plant: "P07", failed: 4, tested: 100, rate: 0.04 });
    expect(r[1].rate).toBeNull();
  });
});

describe("niceDomain bounds", () => {
  it("does not pad below zero or above 100% when the data stays inside", () => {
    const { domain } = niceDomain([0.001, 0.065, 0.02], 5, { min: 0 });
    expect(domain[0]).toBe(0);
    const pct = niceDomain([0.5, 0.99, 1], 5, { min: 0, max: 1 });
    expect(pct.domain[1]).toBe(1);
    expect(niceDomain([-0.2, 0.5], 5, { min: 0 }).domain[0]).toBeLessThan(0); // data below the bound still shows
  });
});

describe("niceDomain", () => {
  it("pads past the extremes onto round ticks", () => {
    const { domain, ticks } = niceDomain([0.93, 1.0, 0.97, 1]);
    expect(domain[0]).toBeLessThan(0.93);
    expect(domain[1]).toBeGreaterThan(1.0);
    expect(ticks).toEqual([0.92, 0.94, 0.96, 0.98, 1, 1.02]);
  });
  it("handles a single value and empty input", () => {
    expect(niceDomain([5]).domain[0]).toBeLessThan(5);
    expect(niceDomain([]).domain).toEqual([0, 1]);
  });
});
