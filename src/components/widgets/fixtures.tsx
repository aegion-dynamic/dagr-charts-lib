/** @jsxRuntime automatic @jsxImportSource react */
/**
 * Story fixtures for the dashboard widgets: rows shaped like the bundle data
 * sources (portfolio.returns, risk.var-by-desk, risk.exposure) and a harness
 * that plays the renderer's part (param state, select/toggle) so filters and
 * selections are interactive in Storybook. Not imported by app code.
 */
import { useState, type ReactNode } from "react";

import type {
  InteractionEvent,
  InteractionPayload,
  ParamValue,
  QueryColumn,
  QueryState,
  Row,
  WidgetComponent,
  WidgetProps,
} from "../contract";
import type { Widget } from "../dashboard-spec";

const DAY = 86_400_000;
const END = Date.UTC(2026, 10, 7);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Deterministic pseudo-random walk so stories are stable. */
function walk(seed: number, n: number, start: number, vol: number): number[] {
  let x = seed;
  const out: number[] = [];
  let v = start;
  for (let i = 0; i < n; i++) {
    x = (x * 9301 + 49297) % 233280;
    v += ((x / 233280) - 0.48) * vol;
    out.push(Math.round(v * 100) / 100);
  }
  return out;
}

export const portfolioColumns: QueryColumn[] = [
  { name: "as_of_date", type: "date", role: "time" },
  { name: "portfolio", type: "number", role: "measure", format: "percent" },
  { name: "benchmark", type: "number", role: "measure", format: "percent" },
];

/** portfolio.returns, daily, 60 days: cumulative portfolio vs benchmark return. */
export const portfolioRows: Row[] = (() => {
  const p = walk(7, 60, 0, 0.004);
  const b = walk(11, 60, 0, 0.003);
  return p.map((v, i) => ({ as_of_date: iso(END - (59 - i) * DAY), portfolio: Math.round(v * 10000) / 10000, benchmark: Math.round(b[i] * 10000) / 10000 }));
})();

export const monthlyColumns: QueryColumn[] = [
  { name: "as_of_date", type: "date", role: "time" },
  { name: "monthly", type: "number", role: "measure", format: "percent" },
];

export const monthlyRows: Row[] = [0.021, -0.008, 0.034, 0.012, -0.015, 0.028, 0.019, 0.007, 0.023, -0.004, 0.018].map((v, i) => ({
  as_of_date: `2026-${String(i + 1).padStart(2, "0")}-01`,
  monthly: v,
}));

export const varColumns: QueryColumn[] = [
  { name: "as_of_date", type: "date", role: "time" },
  { name: "desk", type: "string", role: "dimension" },
  { name: "var", type: "number", role: "measure", format: "currency" },
];

/** risk.var-by-desk, 30 days × 3 desks. */
export const varRows: Row[] = (() => {
  const desks: [string, number, number][] = [
    ["equities", 400_000, 3],
    ["rates", 290_000, 5],
    ["credit", 130_000, 9],
  ];
  return desks.flatMap(([desk, base, seed]) =>
    walk(seed, 30, base, 18_000).map((v, i) => ({ as_of_date: iso(END - (29 - i) * DAY), desk, var: Math.round(v) })),
  );
})();

export const exposureColumns: QueryColumn[] = [
  { name: "ticker", type: "string", role: "dimension" },
  { name: "desk", type: "string", role: "dimension" },
  { name: "mv_usd", type: "number", role: "measure", format: "currency" },
  { name: "qty", type: "number", role: "measure" },
];

export const exposureRows: Row[] = [
  { ticker: "UST10Y", desk: "rates", mv_usd: 4_875_000, qty: 50_000 },
  { ticker: "MSFT", desk: "equities", mv_usd: 3_356_000, qty: 8_000 },
  { ticker: "AAPL", desk: "equities", mv_usd: 2_714_400, qty: 12_000 },
  { ticker: "IG-CDX", desk: "credit", mv_usd: 1_990_000, qty: 20_000 },
  { ticker: "BUND", desk: "rates", mv_usd: 1_420_000, qty: 9_000 },
  { ticker: "NVDA", desk: "equities", mv_usd: 1_180_000, qty: 1_200 },
  { ticker: "HY-CDX", desk: "credit", mv_usd: 860_000, qty: 7_500 },
];

/** Exposure aggregated by ticker (what `chart.bar` in risk-overview queries). */
export const exposureByTicker: Row[] = exposureRows.map((r) => ({ ticker: r.ticker, mv: r.mv_usd }));

export function query(rows: Row[], columns: QueryColumn[], overrides: Partial<QueryState> = {}): QueryState {
  return { status: "success", rows, columns, refetch: () => undefined, ...overrides };
}

export const loading: QueryState = { status: "loading", rows: [], columns: [], refetch: () => undefined };
export const empty: QueryState = { status: "success", rows: [], columns: [], refetch: () => undefined };
export const failed: QueryState = {
  status: "error",
  rows: [],
  columns: [],
  error: "data source 'risk.var-by-desk' has no materialised version yet",
  refetch: () => undefined,
};
export const idle: QueryState = { status: "idle", rows: [], columns: [], refetch: () => undefined };

function resolveTemplate(template: string, params: Record<string, ParamValue>): string {
  return template.replace(/\{\{\s*\$([a-z_][a-z0-9_]*)(?:\.(start|end))?\s*\}\}/gi, (_, name: string, part?: string) => {
    const v = params[name];
    if (v && typeof v === "object" && !Array.isArray(v)) return String(part === "start" ? v.start : v.end);
    if (Array.isArray(v)) return v.join(", ");
    return v == null ? "" : String(v);
  });
}

export interface HarnessProps {
  component: WidgetComponent;
  spec: Widget;
  data?: QueryState;
  compareData?: QueryState;
  initialParams?: Record<string, ParamValue>;
  paramSpec?: WidgetProps["paramSpec"];
  minHeight?: number;
  renderNested?: WidgetProps["renderNested"];
  /** Width of the frame the widget sits in (the renderer's slot). */
  width?: number;
  dark?: boolean;
}

/**
 * Plays the renderer: keeps params, applies `select` interactions (set +
 * toggle) and shows the resulting param values under the widget.
 */
export function WidgetHarness({
  component: Component,
  spec,
  data = idle,
  compareData,
  initialParams = {},
  paramSpec,
  minHeight,
  renderNested,
  width = 640,
  dark = false,
}: HarnessProps) {
  const [params, setParams] = useState<Record<string, ParamValue>>(initialParams);
  const [log, setLog] = useState<string[]>([]);

  const selection: InteractionPayload = {};
  (spec.interactions ?? []).forEach((i) => {
    if (i.event === "select" && i.set && params[i.set.param] != null) selection[i.set.from] = params[i.set.param];
  });

  function emit(event: InteractionEvent, payload: InteractionPayload) {
    setLog((l) => [`${event} ${JSON.stringify(payload)}`, ...l].slice(0, 4));
    (spec.interactions ?? [])
      .filter((i) => i.event === event && i.set)
      .forEach((i) => {
        const value = payload[i.set!.from] as ParamValue;
        setParams((p) => ({ ...p, [i.set!.param]: i.toggle && p[i.set!.param] === value ? null : value }));
      });
  }

  const frame: ReactNode = (
    <div className={dark ? "dark" : undefined}>
      <div className="bg-cds-background p-4" style={{ width }}>
        <div className="bg-cds-layer-01 p-4">
          {spec.title ? <h3 className="mb-3 type-heading-compact-01 text-cds-text-primary">{spec.title}</h3> : null}
          <Component
            spec={spec}
            data={data}
            compareData={compareData}
            params={params}
            setParam={(name, value) => setParams((p) => ({ ...p, [name]: value }))}
            paramSpec={paramSpec}
            emit={emit}
            selection={selection}
            resolveText={(t) => resolveTemplate(t, params)}
            renderNested={renderNested}
            minHeight={minHeight}
          />
        </div>
        <pre className="mt-3 max-h-32 overflow-auto type-code-01 text-cds-text-helper">
          params: {JSON.stringify(params)}
          {log.length ? `\nevents: ${log.join("\n        ")}` : ""}
        </pre>
      </div>
    </div>
  );
  return frame;
}
