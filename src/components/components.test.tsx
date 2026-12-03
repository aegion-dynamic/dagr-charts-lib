// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { parseSpec } from "../spec/parse";
import type { ChartSpec } from "../spec/types";
import { catalogue } from "../widgets/catalogue";
import { DagrChart, specToWidget } from "./DagrChart";
import { CHART_COMPONENTS, chartComponent, createWidgetRegistry, registerChartWidgets } from "./registry";
import { StaticWidget } from "./StaticWidget";

// Recharts' ResponsiveContainer measures its parent; jsdom has no layout.
class RO {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;

afterEach(cleanup);

const example = (name: string) =>
  parseSpec(JSON.parse(readFileSync(join(__dirname, "../../examples/charts", name), "utf8"))) as ChartSpec;

describe("registry", () => {
  it("every catalogue component exists, and every component is in the catalogue", () => {
    const named = catalogue.widgets.map((w) => w.component).filter((c): c is string => Boolean(c));
    for (const c of named) expect(CHART_COMPONENTS[c], c).toBeDefined();
    for (const c of Object.keys(CHART_COMPONENTS)) expect(named, c).toContain(c);
  });

  it("registers the shipped widget types", () => {
    const reg = createWidgetRegistry();
    const types = registerChartWidgets(reg);
    expect(types).toContain("chart.flow@1");
    expect(types).toContain("table.events@1");
    expect(types).not.toContain("text.markdown@1");
    expect(reg.resolve("filter.select@1")?.isFilter).toBe(true);
    expect(chartComponent("chart.flow")).toBe(CHART_COMPONENTS.ProcessFlowWidget);
  });
});

describe("specToWidget", () => {
  it("maps process documents onto chart.flow@1", () => {
    const m = specToWidget(example("article-process.json"))!;
    expect(m.widget.type).toBe("chart.flow@1");
    expect(m.widget.encoding).toEqual({ category: "stage", label: "title", detail: "who" });
    expect((m.widget.options!.stages as unknown[])[4]).toEqual({ name: "Published", tone: "good" });
    expect(m.rows).toHaveLength(11);
  });

  it("maps events documents onto table.events@1", () => {
    const m = specToWidget(example("platform-events.json"))!;
    expect(m.widget.type).toBe("table.events@1");
    expect(m.widget.encoding).toEqual({ time: "ts", severity: "severity", message: "line", source: "service" });
    expect(m.widget.options).toMatchObject({ order: "desc", severityMap: { P0: "critical" } });
  });

  it("returns null for kinds it does not render yet", () => {
    expect(specToWidget(example("active-scatter.json"))).toBeNull();
  });
});

describe("rendering", () => {
  it("DagrChart draws a process document: one node per stage with counts", () => {
    render(<DagrChart spec={example("article-process.json")} />);
    expect(screen.getByText("Article pipeline")).toBeTruthy();
    expect(screen.getAllByText("Legal review").length).toBeGreaterThan(0);
  });

  it("DagrChart lists events, P0 read as critical", () => {
    render(<DagrChart spec={example("platform-events.json")} />);
    expect(screen.getByText(/RFC connection pool exhausted/)).toBeTruthy();
    expect(screen.getAllByText(/critical/i).length).toBeGreaterThan(0);
  });

  it("StaticWidget keeps a filter's param and reports select events", () => {
    const onEvent = vi.fn();
    render(
      <StaticWidget
        spec={{ type: "table@1", interactions: [{ event: "select", set: { param: "t", from: "column.ticker" } }] } as never}
        rows={[{ ticker: "AAPL", w: 1 }, { ticker: "MSFT", w: 2 }]}
        columns={[{ name: "ticker", role: "dimension" }, { name: "w", role: "measure" }]}
        onEvent={onEvent}
      />,
    );
    fireEvent.click(screen.getByText("MSFT"));
    expect(onEvent).toHaveBeenCalledWith("select", expect.objectContaining({ "column.ticker": "MSFT" }));
  });

  it("mounts every shipped component without crashing", () => {
    for (const w of catalogue.widgets) {
      if (!w.component) continue;
      const { unmount } = render(<StaticWidget spec={{ type: w.type, ...(w.defaults ?? {}) } as never} rows={[]} />);
      unmount();
    }
  });
});
