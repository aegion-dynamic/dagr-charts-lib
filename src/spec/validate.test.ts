import { describe, expect, it } from "vitest";
import { DagrSpecError, parseSpec, validateSpec, type Issue } from "./parse";

/** Minimal valid vertical bar chart; tests override pieces. */
function bar(over: Record<string, unknown> = {}) {
  return {
    version: "1.0.0",
    kind: "cartesian",
    data: [{ m: "Jan", a: 1, b: 2 }],
    axes: [
      { id: "x", position: "bottom", scale: "band", dataKey: "m" },
      { id: "y", position: "left", scale: "linear" },
    ],
    series: [{ mark: "bar", dataKey: "a" }],
    ...over,
  };
}

function errors(input: unknown): Issue[] {
  const res = validateSpec(input);
  if (res.ok) throw new Error("expected validation to fail");
  return res.errors;
}

function expectError(input: unknown, path: string, message: RegExp | string) {
  const errs = errors(input);
  const match = errs.find((e) => e.path === path && (typeof message === "string" ? e.message.includes(message) : message.test(e.message)));
  expect(match, `no error at "${path}" matching ${message}; got ${JSON.stringify(errs, null, 2)}`).toBeDefined();
}

describe("structure", () => {
  it("accepts the minimal spec", () => {
    expect(validateSpec(bar())).toMatchObject({ ok: true, warnings: [] });
  });

  it("requires a 1.x version at the top level", () => {
    const noVersion: Record<string, unknown> = { ...bar() };
    delete noVersion.version;
    expectError(noVersion, "version", 'required: "version"');
    expectError(bar({ version: "2.0.0" }), "version", "accepts \"1.x.y\"");
  });

  it("rejects unknown kinds and marks with the allowed list", () => {
    expectError(bar({ kind: "line" }), "kind", "expected cartesian, polar");
    expectError(bar({ series: [{ mark: "pie", dataKey: "a" }] }), "series[0].mark", "expected bar, line, area, scatter or errorBar");
  });

  it("rejects unknown enum values", () => {
    expectError(
      bar({ axes: [{ id: "x", position: "bottom", scale: "category", dataKey: "m" }, { id: "y", position: "left", scale: "linear" }] }),
      "axes[0].scale",
      "Invalid option",
    );
  });

  it("names missing required fields", () => {
    expectError(bar({ series: [{ mark: "bar" }] }), "series[0].dataKey", 'required field "dataKey" is missing');
  });

  it("explains invalid colours", () => {
    // Ambiguous: no colour form is a clear best match.
    expectError(bar({ series: [{ mark: "bar", dataKey: "a", color: { hue: 2 } }] }), "series[0].color", "invalid colour");
    // Unambiguous: the { palette } form is the clear match, so its own error is reported.
    expectError(bar({ series: [{ mark: "bar", dataKey: "a", color: { palette: "two" } }] }), "series[0].color.palette", "expected number");
  });

  it("reports the specific problem in a nearly-right colour", () => {
    expectError(
      bar({ series: [{ mark: "bar", dataKey: "a", color: { scale: "sequential", field: "a", domain: [2, 1] } }] }),
      "series[0].color.domain",
      "strictly increasing",
    );
    expectError(
      bar({ series: [{ mark: "bar", dataKey: "a", color: { scale: "diverging", field: "a", domain: [0, 1] } }] }),
      "series[0].color.domain",
      "3 domain stops",
    );
  });

  it("requires a currency code for currency formats", () => {
    expectError(
      bar({ series: [{ mark: "bar", dataKey: "a", format: { type: "currency" } }] }),
      "series[0].format.currency",
      "needs a \"currency\" code",
    );
  });

  it("warns about and drops unknown fields", () => {
    const res = validateSpec(bar({ colour: "red", series: [{ mark: "bar", dataKey: "a", fil: "#000" }] }));
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([
      { path: "series[0].fil", message: 'unknown field "fil" ignored' },
      { path: "colour", message: 'unknown field "colour" ignored' },
    ]);
    if (res.ok) expect("colour" in res.spec).toBe(false);
  });

  it("keeps arbitrary row, extensions and params keys without warnings", () => {
    const res = validateSpec(bar({ data: [{ m: "Jan", a: 1, extra: "x" }], extensions: { recharts: { root: { foo: 1 } } } }));
    expect(res).toMatchObject({ ok: true, warnings: [] });
  });
});

describe("cartesian rules", () => {
  it("rejects duplicate series ids", () => {
    expectError(bar({ series: [{ mark: "bar", dataKey: "a" }, { mark: "line", dataKey: "a" }] }), "series[1].dataKey", 'duplicate series id "a"');
  });

  it("rejects unknown axis references", () => {
    expectError(bar({ series: [{ mark: "bar", dataKey: "a", y: "y2" }] }), "series[0].y", 'unknown axis "y2"');
  });

  it("rejects x axes positioned left/right", () => {
    expectError(
      bar({ axes: [{ id: "x", position: "left", scale: "band", dataKey: "m" }, { id: "y", position: "left", scale: "linear" }] }),
      "series[0].x",
      'must be at "bottom" or "top"',
    );
  });

  it("requires horizontal orientation for a band axis on y", () => {
    const axes = [
      { id: "x", position: "bottom", scale: "linear" },
      { id: "y", position: "left", scale: "band", dataKey: "m" },
    ];
    expectError(bar({ axes }), "series[0]", 'set layout.orientation to "horizontal"');
    expect(validateSpec(bar({ axes, layout: { orientation: "horizontal" } })).ok).toBe(true);
  });

  it("requires exactly one band/point/time axis per bar/line series", () => {
    expectError(
      bar({ axes: [{ id: "x", position: "bottom", scale: "linear" }, { id: "y", position: "left", scale: "linear" }] }),
      "series[0]",
      "exactly one band/point/time axis (uses 0)",
    );
  });

  it("requires a dataKey on band axes", () => {
    expectError(
      bar({ axes: [{ id: "x", position: "bottom", scale: "band" }, { id: "y", position: "left", scale: "linear" }] }),
      "axes[0].dataKey",
      "needs a dataKey",
    );
  });

  it("checks numeric domains", () => {
    expectError(
      bar({ axes: [{ id: "x", position: "bottom", scale: "band", dataKey: "m" }, { id: "y", position: "left", scale: "log", domain: [0, 10] }] }),
      "axes[1].domain[0]",
      "> 0",
    );
    expectError(
      bar({ axes: [{ id: "x", position: "bottom", scale: "band", dataKey: "m" }, { id: "y", position: "left", scale: "linear", domain: [5, 1] }] }),
      "axes[1].domain",
      "reversed",
    );
  });

  it("checks errorBar targets", () => {
    expectError(bar({ series: [{ mark: "bar", dataKey: "a" }, { mark: "errorBar", dataKey: "b", of: "zz", direction: "y" }] }), "series[1].of", 'unknown series "zz"');
  });

  it("rejects stacks that mix marks", () => {
    expectError(
      bar({ series: [{ mark: "bar", dataKey: "a", stack: "s" }, { mark: "area", dataKey: "b", stack: "s" }] }),
      "series[1].stack",
      "mixes bar",
    );
  });

  it("checks reference and brush axes", () => {
    expectError(bar({ references: [{ mark: "line", axis: "y9", value: 0 }] }), "references[0].axis", 'unknown axis "y9"');
    expectError(bar({ brush: { show: true, dataKey: "a" } }), "brush.dataKey", "band/point/time axis");
  });

  it("warns on keys missing from the data and unused seriesMeta", () => {
    const res = validateSpec(bar({ series: [{ mark: "bar", dataKey: "zz" }], seriesMeta: { a: { label: "A" } } }));
    expect(res.ok).toBe(true);
    expect(res.warnings.map((w) => w.path)).toEqual(["series[0].dataKey", "seriesMeta.a"]);
  });

  it("warns on per-row colours for lines", () => {
    const res = validateSpec(bar({ series: [{ mark: "line", dataKey: "a", color: { field: "c" } }] }));
    expect(res.warnings).toEqual([{ path: "series[0].color", message: expect.stringContaining("not supported on line") }]);
  });
});

describe("other kinds", () => {
  it("rejects pie mixed with radar and radar without angleAxis", () => {
    const polar = {
      version: "1.0.0",
      kind: "polar",
      data: [{ n: "a", v: 1 }],
      series: [{ mark: "pie", dataKey: "v", nameKey: "n" }, { mark: "radar", dataKey: "v" }],
    };
    expectError(polar, "series", "cannot be mixed");
    expectError(polar, "polar.angleAxis", "need polar.angleAxis");
  });

  it("checks tree nodes", () => {
    expectError(
      {
        version: "1.0.0",
        kind: "hierarchy",
        dataMode: "tree",
        data: { name: "root", children: [{ name: "a" }, { label: "b", value: 1 }] },
        hierarchy: { mark: "treemap" },
      },
      "data.children[0]",
      'leaf node needs a numeric "value"',
    );
  });

  it("detects sankey cycles and dangling links", () => {
    const flow = (links: unknown[]) => ({
      version: "1.0.0",
      kind: "flow",
      dataMode: "graph",
      data: { nodes: [{ id: "a" }, { id: "b" }, { id: "c" }], links },
      flow: { mark: "sankey" },
    });
    expectError(
      flow([{ source: "a", target: "b", value: 1 }, { source: "b", target: "c", value: 1 }, { source: "c", target: "a", value: 1 }]),
      "data.links",
      "cycle (a → b → c → a)",
    );
    expectError(flow([{ source: "a", target: "z", value: 1 }]), "data.links[0].target", 'unknown node "z"');
    expect(validateSpec(flow([{ source: 0, target: 2, value: 1 }])).ok).toBe(true);
  });

  it("checks table column references", () => {
    expectError(
      {
        version: "1.0.0",
        kind: "table",
        data: [{ a: 1 }],
        table: { columns: [{ key: "a" }], sort: { key: "b", dir: "asc" }, totals: { show: true, columns: { c: "sum" } } },
      },
      "table.sort.key",
      'sort key "b"',
    );
  });
});

describe("dashboard rules", () => {
  const item = (over: Record<string, unknown> = {}) => ({ id: "one", col: 6, chart: bar({ version: undefined }), ...over });
  const dash = (items: unknown[], params: Record<string, unknown> = { group: null }) => ({
    version: "1.0.0",
    kind: "dashboard",
    params,
    items,
  });

  it("accepts embedded charts without a version", () => {
    const chart: Record<string, unknown> = { ...bar() };
    delete chart.version;
    expect(validateSpec(dash([{ id: "one", col: 6, chart }]))).toMatchObject({ ok: true, warnings: [] });
  });

  it("prefixes nested chart errors with the item path", () => {
    expectError(dash([item({ chart: bar({ series: [{ mark: "bar", dataKey: "a", y: "q" }] }) })]), "items[0].chart.series[0].y", 'unknown axis "q"');
  });

  it("does not allow nested dashboards", () => {
    expectError(dash([item({ chart: dash([item()]) })]), "items[0].chart.kind", "expected cartesian, polar");
  });

  it("needs exactly one of chart/src", () => {
    expectError(dash([item({ src: "/api/x" })]), "items[0]", "not both");
    expectError(dash([{ id: "one", col: 6 }]), "items[0]", 'needs a "chart" or a "src"');
  });

  it("checks grid span, params and bindings", () => {
    expectError(dash([item({ col: 8, colStart: 6 })]), "items[0].col", "spans to column 13");
    expectError(dash([{ id: "d", col: 6, src: "/api/x?g={params.grp}" }]), "items[0].src", '"grp" is not declared');
    expectError(
      dash([item(), { id: "d", col: 6, src: "/api/x", bind: { "params.group": { from: "nope", event: "select", path: "x" } } }]),
      'items[1].bind["params.group"].from',
      'unknown item "nope"',
    );
    expectError(
      dash([item(), { id: "d", col: 6, src: "/api/x", bind: { group: { from: "one", event: "select", path: "x" } } }]),
      "items[1].bind.group",
      '"params.<name>"',
    );
  });
});

describe("parseSpec", () => {
  it("returns the spec and reports warnings", () => {
    const warnings: Issue[] = [];
    const spec = parseSpec(bar({ extra: 1 }), { onWarning: (w) => warnings.push(w) });
    expect(spec.kind).toBe("cartesian");
    expect(warnings).toHaveLength(1);
  });

  it("throws DagrSpecError with paths", () => {
    try {
      parseSpec(bar({ series: [{ mark: "pie", dataKey: "a" }] }));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DagrSpecError);
      expect((e as DagrSpecError).path).toBe("series[0].mark");
      expect((e as DagrSpecError).message).toContain("series[0].mark:");
    }
  });
});

describe("process and events", () => {
  const proc = (process: Record<string, unknown>, data: unknown[] = [{ stage: "Draft", title: "A" }]) => ({
    version: "1.1.0",
    kind: "process",
    data,
    process: { stageKey: "stage", ...process },
  });
  const ev = (events: Record<string, unknown> = {}) => ({
    version: "1.1.0",
    kind: "events",
    data: [{ ts: "2026-12-03T14:00:00Z", sev: "ERROR", line: "boom" }],
    events: { timeKey: "ts", severityKey: "sev", messageKey: "line", ...events },
  });

  it("accepts minimal documents of both kinds", () => {
    expect(validateSpec(proc({})).ok).toBe(true);
    expect(validateSpec(proc({ stages: ["Draft", { id: "Done", column: 1, tone: "good" }], transitions: [{ from: "Draft", to: "Done" }] })).ok).toBe(true);
    expect(validateSpec(ev()).ok).toBe(true);
  });

  it("checks stages and transitions", () => {
    expectError(proc({ stages: ["A", { id: "A" }] }), "process.stages[1]", 'duplicate stage id "A"');
    expectError(proc({ transitions: [{ from: "A", to: "B" }] }), "process.transitions", "need declared");
    expectError(proc({ stages: ["A", "B"], transitions: [{ from: "A", to: "C" }] }), "process.transitions[0].to", 'unknown stage "C"');
    expectError(proc({ stages: ["A", "B"], transitions: [{ from: "A", to: "A" }] }), "process.transitions[0]", "itself");
    expectError(proc({ stages: ["A", "B"], transitions: [{ from: "A", to: "B" }, { from: "A", to: "B" }] }), "process.transitions[1]", "duplicate transition");
    expect(errors(proc({ stages: [{ id: "A", tone: "great" }] })).length).toBeGreaterThan(0);
  });

  it("checks event levels, maps and time formats", () => {
    expect(errors(ev({ severityMap: { P0: "fatal" } })).length).toBeGreaterThan(0);
    expectError(ev({ severityMap: { p0: "critical", P0: "error" } }), "events.severityMap.P0", "mapped twice");
    expectError(ev({ timeFormat: { type: "percent" } }), "events.timeFormat.type", "date");
    expect(validateSpec(ev({ severityMap: { P0: "critical" }, order: "asc", timeFormat: { type: "date" } })).ok).toBe(true);
  });

  it("warns on keys missing from the data", () => {
    const w = validateSpec(proc({ itemKey: "nope" })).warnings;
    expect(w.some((x) => x.path === "process.itemKey")).toBe(true);
    const w2 = validateSpec(ev({ sourceKey: "host" })).warnings;
    expect(w2.some((x) => x.path === "events.sourceKey")).toBe(true);
  });
});
