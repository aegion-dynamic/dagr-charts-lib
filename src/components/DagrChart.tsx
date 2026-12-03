/** @jsxRuntime automatic @jsxImportSource react */
/**
 * Renders a dagr-chart-spec document (docs/chart-spec.md) with this package's widgets.
 *
 * `specToWidget` maps a chart document onto a dashboard widget spec plus its rows; `DagrChart`
 * renders that with `StaticWidget`. Kinds mapped so far: `process` → chart.flow@1,
 * `events` → table.events@1, `funnel` → chart.funnel@1, `table` → table@1. Other kinds return
 * null (the renderer shows a notice); they follow the migration plan in docs/chart-spec.md §12.
 */
import type { ChartSpec, Format } from "../spec/types";
import type { InteractionEvent, InteractionPayload, Row } from "./contract";
import type { Widget } from "./dashboard-spec";
import { StaticWidget } from "./StaticWidget";

export interface MappedChart {
  widget: Widget;
  rows: Row[];
}

/** Format DSL → the widgets' coarser `format` names. */
function widgetFormat(f: Format | undefined): string | undefined {
  switch (f?.type) {
    case "percent":
      return "percent";
    case "currency":
      return "currency";
    case "integer":
      return "integer";
    case "number":
      return f.decimals === 0 ? "integer" : "decimal";
    case "date":
      return "date";
    default:
      return undefined;
  }
}

const compact = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Select interactions on the chart become a `select` the widget reports (no param to write). */
function selectable(spec: ChartSpec): Pick<Widget, "interactions"> {
  return spec.interactions?.select?.enabled ? { interactions: [{ event: "select" }] as Widget["interactions"] } : {};
}

export function specToWidget(spec: ChartSpec): MappedChart | null {
  const title = spec.title;
  switch (spec.kind) {
    case "process": {
      const p = spec.process;
      return {
        rows: spec.data,
        widget: compact({
          type: "chart.flow@1",
          title,
          description: spec.caption,
          encoding: compact({ category: p.stageKey, label: p.itemKey, detail: p.detailKey }),
          options: compact({
            stages: p.stages?.map((s) => (typeof s === "string" ? s : compact({ name: s.id, label: s.label, column: s.column, tone: s.tone }))),
            transitions: p.transitions,
            maxItems: p.maxItems,
            showShare: p.showShare,
            unmapped: p.unmapped,
          }),
          ...selectable(spec),
        }) as Widget,
      };
    }
    case "events": {
      const e = spec.events;
      return {
        rows: spec.data,
        widget: compact({
          type: "table.events@1",
          title,
          description: spec.caption,
          encoding: compact({ time: e.timeKey, severity: e.severityKey, message: e.messageKey, source: e.sourceKey }),
          options: compact({
            pageSize: e.pageSize,
            order: e.order === "data" ? "query" : e.order,
            search: e.search,
            severityMap: e.severityMap,
            wrap: e.wrap,
          }),
          ...selectable(spec),
        }) as Widget,
      };
    }
    case "funnel":
      return {
        rows: spec.data,
        widget: compact({
          type: "chart.funnel@1",
          title,
          description: spec.caption,
          encoding: { category: spec.funnel.nameKey, value: spec.funnel.dataKey },
          ...selectable(spec),
        }) as Widget,
      };
    case "table":
      return {
        rows: spec.data,
        widget: compact({
          type: "table@1",
          title,
          description: spec.caption,
          options: compact({
            pageSize: spec.table.pageSize,
            columns: spec.table.columns.map((c) => compact({ name: c.key, label: c.label, format: widgetFormat(c.format), bar: c.bar?.show || undefined })),
          }),
          ...selectable(spec),
        }) as Widget,
      };
    default:
      return null;
  }
}

export interface DagrChartProps {
  /** A parsed chart document (use `parseSpec` from @dagr/charts-lib/spec first). */
  spec: ChartSpec;
  onEvent?: (event: InteractionEvent, payload: InteractionPayload) => void;
  minHeight?: number;
  /** Shows the document's title above the chart. Default true. */
  showTitle?: boolean;
}

export function DagrChart({ spec, onEvent, minHeight, showTitle = true }: DagrChartProps) {
  const mapped = specToWidget(spec);
  if (!mapped) {
    return (
      <p className="type-body-01 text-cds-text-helper">
        Chart kind “{spec.kind}” is specified but not rendered by @dagr/charts-lib yet.
      </p>
    );
  }
  return (
    <figure className="m-0">
      {showTitle && spec.title ? <figcaption className="mb-3 type-heading-compact-01 text-cds-text-primary">{spec.title}</figcaption> : null}
      <StaticWidget spec={mapped.widget} rows={mapped.rows} onEvent={onEvent} minHeight={minHeight} />
      {spec.caption ? <p className="mt-2 type-helper-text-01 text-cds-text-helper">{spec.caption}</p> : null}
    </figure>
  );
}
