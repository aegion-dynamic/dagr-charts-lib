/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useRef, useState, type ReactNode, type ReactElement } from "react";
import { BarChart3, CircleAlert, CircleCheck, CircleX, Table2 } from "lucide-react";

import { Button } from "../../ui/button";
import { Skeleton } from "../../ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";
import { categoryTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { QueryColumn, QueryState, Row } from "../contract";
import { ragStatus, statusFromText, toNum, type RagRule, type Status } from "../../logic/viz";
import { cn } from "../../ui/cn";


// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

export const SERIES_SLOTS = 8;
export const OTHER_LABEL = "Other";

/** CSS colour for a categorical slot (0-based); slots past 7 never happen: callers fold into Other. */
export function slotColor(slot: number): string {
  return `var(--viz-${Math.min(slot, SERIES_SLOTS - 1) + 1})`;
}

/**
 * Colour follows the entity, never its rank: the first time a series value is
 * seen it takes the next free slot and keeps it for the life of the widget,
 * so a filter that drops a series never repaints the survivors. "Other" is
 * always the last slot.
 */
export function useStableSlots(keys: string[]): (key: string) => string {
  const map = useRef(new Map<string, number>());
  keys.forEach((k) => {
    if (k === OTHER_LABEL || map.current.has(k)) return;
    if (map.current.size < SERIES_SLOTS - 1) map.current.set(k, map.current.size);
  });
  return (key: string) => (key === OTHER_LABEL ? slotColor(SERIES_SLOTS - 1) : slotColor(map.current.get(key) ?? SERIES_SLOTS - 1));
}

// ---------------------------------------------------------------------------
// Data helpers
// ---------------------------------------------------------------------------

export function columnFormat(columns: QueryColumn[], name: string | undefined): ValueFormat | undefined {
  if (!name) return undefined;
  const c = columns.find((col) => col.name === name);
  if (c?.format) return c.format as ValueFormat;
  if (c?.type === "date") return "date";
  if (c?.type === "datetime") return "datetime";
  return undefined;
}

const ISO_CURRENCY = /^[A-Z]{3}$/;

/**
 * Currency for formatting: `options.currency` when set, else the `unit` of the first
 * named column that is an ISO 4217 code (data sources declare e.g. `unit: OMR`).
 * Undefined means the formatter's default (USD).
 */
export function columnCurrency(
  columns: QueryColumn[],
  names: Array<string | undefined>,
  options?: Record<string, unknown>,
): string | undefined {
  const explicit = optionString(options, "currency");
  if (explicit) return explicit;
  for (const name of names) {
    const unit = columns.find((c) => c.name === name)?.unit;
    if (unit && ISO_CURRENCY.test(unit)) return unit;
  }
  return undefined;
}

export function isTimeColumn(columns: QueryColumn[], name: string | undefined, rows: Row[]): boolean {
  if (!name) return false;
  const c = columns.find((col) => col.name === name);
  if (c?.role === "time" || c?.type === "date" || c?.type === "datetime") return true;
  const v = rows.find((r) => r[name] != null)?.[name];
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);
}

export function numeric(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

/**
 * Long rows → wide rows for a series chart: one entry per x with one key per
 * series value. More than `maxSeries` series fold the smallest (by absolute
 * total) into "Other" (summed), so hues are never cycled or generated.
 */
export function pivotSeries(
  rows: Row[],
  x: string,
  y: string,
  series: string,
  maxSeries = SERIES_SLOTS,
  /** Keep the query's category order (its orderBy) instead of sorting x as text — for non-time category axes. */
  keepOrder = false,
): { data: Row[]; keys: string[] } {
  const totals = new Map<string, number>();
  rows.forEach((r) => {
    const k = String(r[series] ?? "—");
    totals.set(k, (totals.get(k) ?? 0) + Math.abs(numeric(r[y]) ?? 0));
  });
  let keys = [...totals.keys()];
  let folded = new Set<string>();
  if (keys.length > maxSeries) {
    const ranked = [...keys].sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
    folded = new Set(ranked.slice(maxSeries - 1));
    keys = keys.filter((k) => !folded.has(k)).concat(OTHER_LABEL);
  }
  const byX = new Map<string, Row>();
  rows.forEach((r) => {
    const xv = String(r[x] ?? "");
    const k = folded.has(String(r[series] ?? "—")) ? OTHER_LABEL : String(r[series] ?? "—");
    const entry = byX.get(xv) ?? { [x]: r[x] };
    const v = numeric(r[y]);
    entry[k] = v === null ? (entry[k] ?? null) : ((numeric(entry[k]) ?? 0) + v);
    byX.set(xv, entry);
  });
  const data = keepOrder ? [...byX.values()] : [...byX.values()].sort((a, b) => String(a[x]).localeCompare(String(b[x])));
  return { data, keys };
}

// ---------------------------------------------------------------------------
// States inside the widget body
// ---------------------------------------------------------------------------

export interface WidgetBodyStateProps {
  data: QueryState;
  /** Rows the widget actually renders (after its own filtering); defaults to data.rows. */
  isEmpty?: boolean;
  minHeight?: number;
  emptyText?: string;
  /** Rendered once there is data; kept mounted (dimmed) while a refetch is loading. */
  children: ReactNode;
}

/**
 * Loading / error / empty handling every widget uses. A first load shows a
 * skeleton; a refetch keeps the previous render dimmed (no skeleton flash).
 */
export function WidgetBodyState({ data, isEmpty, minHeight, emptyText = "No data for the current filters.", children }: WidgetBodyStateProps) {
  const empty = isEmpty ?? data.rows.length === 0;
  if (data.status === "loading" && empty) {
    return <Skeleton className="w-full" style={{ height: minHeight ?? 160 }} aria-label="Loading" />;
  }
  if (data.status === "error") {
    return (
      <div className="flex flex-col items-start gap-2 py-4" role="alert" style={{ minHeight }}>
        <p className="type-body-compact-01 text-cds-text-error">{data.error ?? "The query failed."}</p>
        <Button variant="ghost" size="sm" onClick={data.refetch}>
          Retry
        </Button>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="flex items-center justify-center py-6" style={{ minHeight }}>
        <p className="type-body-compact-01 text-cds-text-secondary">{emptyText}</p>
      </div>
    );
  }
  return (
    <div className="dash-viz relative" data-refetching={data.status === "loading" ? "true" : "false"}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Table view (the relief channel for every chart, and the table widget's body)
// ---------------------------------------------------------------------------

/**
 * Per-column cell treatment for `table@1` (`options.columns[]` objects):
 * `rag` colours a number by thresholds, `status` reads a label column
 * (Green / Amber / Red, High / Medium / Low…) and `bar` draws an in-cell data
 * bar scaled to the column's largest absolute value. Status always ships an
 * icon and the text, never colour alone.
 */
export interface CellSpec {
  label?: string;
  format?: ValueFormat;
  rag?: RagRule;
  status?: boolean | { map?: Record<string, Status> };
  bar?: boolean;
}

const STATUS_ICON = { good: CircleCheck, warning: CircleAlert, critical: CircleX } as const;
const STATUS_COLOR: Record<Status, string> = {
  good: "var(--viz-status-good)",
  warning: "var(--viz-status-warning)",
  critical: "var(--viz-status-critical)",
};
const STATUS_WORD: Record<Status, string> = { good: "on target", warning: "watch", critical: "off target" };

export function StatusMark({ status, children }: { status: Status; children: ReactNode }) {
  const Icon = STATUS_ICON[status];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="size-4 shrink-0" style={{ color: STATUS_COLOR[status] }} aria-hidden />
      <span>{children}</span>
    </span>
  );
}

export interface RowsTableProps {
  columns: string[];
  /** Cell treatments and header labels by column. */
  cells?: Record<string, CellSpec>;
  rows: Row[];
  formats?: Partial<Record<string, ValueFormat>>;
  /** ISO 4217 code for currency-formatted columns (default USD). */
  currency?: string;
  /** Highlighted row predicate (selection). */
  isSelected?: (row: Row) => boolean;
  onRowClick?: (row: Row) => void;
  maxRows?: number;
  className?: string;
  caption?: string;
}

export function RowsTable({ columns, cells = {}, rows, formats = {}, currency, isSelected, onRowClick, maxRows, className, caption }: RowsTableProps) {
  const shown = maxRows ? rows.slice(0, maxRows) : rows;
  const barMax: Record<string, number> = {};
  columns.forEach((c) => {
    if (cells[c]?.bar) barMax[c] = Math.max(0, ...rows.map((r) => Math.abs(toNum(r[c]) ?? 0)));
  });
  const renderCell = (r: Row, c: string): ReactNode => {
    const spec = cells[c];
    const text = formatValue(r[c], spec?.format ?? formats[c], { currency });
    if (!spec) return text;
    if (spec.status) {
      const st = statusFromText(r[c], typeof spec.status === "object" ? spec.status.map : undefined);
      return st ? <StatusMark status={st}>{text}</StatusMark> : text;
    }
    if (spec.rag) {
      const st = ragStatus(r[c], spec.rag);
      return st ? (
        <StatusMark status={st}>
          {text}
          <span className="sr-only"> ({STATUS_WORD[st]})</span>
        </StatusMark>
      ) : (
        text
      );
    }
    if (spec.bar) {
      const v = toNum(r[c]);
      const w = v === null || !barMax[c] ? 0 : (Math.abs(v) / barMax[c]) * 100;
      return (
        <span className="relative flex min-w-24 items-center justify-end">
          <span
            aria-hidden
            className="absolute inset-y-0.5 left-0 rounded-r-[4px]"
            style={{ width: `${w}%`, background: v !== null && v < 0 ? "var(--viz-neg)" : "var(--viz-1)", opacity: 0.22 }}
          />
          <span className="relative">{text}</span>
        </span>
      );
    }
    return text;
  };
  return (
    <div className={cn("overflow-x-auto", className)}>
      <Table>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <TableHeader>
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c} className="type-label-01 whitespace-nowrap">
                {cells[c]?.label ?? c}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r, i) => {
            const selected = isSelected?.(r) ?? false;
            return (
              <TableRow
                key={i}
                data-state={selected ? "selected" : undefined}
                className={cn(onRowClick && "cursor-pointer", selected && "bg-cds-layer-selected-01")}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onRowClick(r);
                        }
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                aria-selected={onRowClick ? selected : undefined}
              >
                {columns.map((c) => (
                  <TableCell key={c} className="type-body-compact-01 whitespace-nowrap tabular-nums">
                    {renderCell(r, c)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {maxRows && rows.length > maxRows ? (
        <p className="px-3 py-2 type-helper-text-01 text-cds-text-helper">
          Showing {maxRows} of {rows.length} rows.
        </p>
      ) : null}
    </div>
  );
}

/** Chart ↔ table switch shown in the top-right of every chart body. */
export function useTableView(): { tableView: boolean; toggle: ReactNode } {
  const [tableView, setTableView] = useState(false);
  const toggle = (
    <Button
      variant="ghost"
      size="sm"
      className="absolute right-0 top-0 z-10 h-8 w-8 p-0"
      onClick={() => setTableView((v) => !v)}
      aria-pressed={tableView}
      aria-label={tableView ? "Show as chart" : "Show as table"}
      title={tableView ? "Show as chart" : "Show as table"}
    >
      {tableView ? <BarChart3 className="size-4" aria-hidden /> : <Table2 className="size-4" aria-hidden />}
    </Button>
  );
  return { tableView, toggle };
}

// ---------------------------------------------------------------------------
// Legend and tooltip
// ---------------------------------------------------------------------------

export interface LegendItem {
  key: string;
  color: string;
  /** Line key for line/area charts, square for bars and slices (the legend mirrors the mark). */
  shape: "line" | "rect";
}

export function VizLegend({ items, position = "bottom" }: { items: LegendItem[]; position?: "bottom" | "right" }) {
  return (
    <ul
      className={cn(
        "flex gap-x-4 gap-y-1 type-label-01 text-cds-text-secondary",
        position === "right" ? "flex-col" : "flex-wrap justify-start pt-2",
      )}
      aria-label="Legend"
    >
      {items.map((it) => (
        <li key={it.key} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={it.shape === "line" ? "h-0.5 w-3.5 rounded-full" : "size-2.5 rounded-[2px]"}
            style={{ background: it.color }}
          />
          <span>{it.key}</span>
        </li>
      ))}
    </ul>
  );
}

export interface TooltipRow {
  key: string;
  color: string;
  value: string;
}

/** Values lead, labels follow; line keys, not boxes. */
export function VizTooltip({ title, rows }: { title: string; rows: TooltipRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="min-w-36 border border-cds-border-subtle-01 bg-cds-layer-01 px-3 py-2 shadow-md">
      <p className="mb-1 type-label-01 text-cds-text-secondary">{title}</p>
      <ul className="space-y-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} />
            <span className="type-body-compact-01 font-semibold tabular-nums text-cds-text-primary">{r.value}</span>
            <span className="type-label-01 text-cds-text-secondary">{r.key}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Max |value| over the given keys, for picking a tick style once per axis. */
export function axisMax(data: Row[], keys: string[]): number {
  let m = 0;
  data.forEach((r) => keys.forEach((k) => (m = Math.max(m, Math.abs(numeric(r[k]) ?? 0)))));
  return m;
}

export function optionString(options: Record<string, unknown> | undefined, key: string): string | undefined {
  const v = options?.[key];
  return typeof v === "string" ? v : undefined;
}

export function optionBool(options: Record<string, unknown> | undefined, key: string): boolean {
  return options?.[key] === true;
}

export function optionNumber(options: Record<string, unknown> | undefined, key: string): number | undefined {
  const v = options?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** Time-axis ticks: month buckets read "Mar 2026"; anything else falls back to the category formatter (e.g. "Mar 4"). */
export function monthOrDayTick(rows: Row[], x: string) {
  const monthly = rows.length > 1 && rows.every((r) => /^\d{4}-\d{2}-01/.test(String(r[x])));
  return (value: unknown) => {
    const s = String(value ?? "");
    if (monthly) {
      const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
      if (!Number.isNaN(d.getTime())) return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
    }
    return categoryTickFormatter(value);
  };
}

/**
 * Wraps a custom Recharts shape so clicking it calls `onSelect` with the datum's row.
 * Recharts 3 does not pass a series' `onClick` through to a custom `shape`, so selectable
 * charts attach the handler to the shape itself (works on Recharts 2 as well).
 */
export function clickableShape<P extends { payload?: unknown }>(
  render: (props: P) => ReactElement,
  onSelect: ((row: Row) => void) | undefined,
): (props: P) => ReactElement {
  if (!onSelect) return render;
  return (props: P) => (
    <g
      style={{ cursor: "pointer" }}
      onClick={() => props.payload && onSelect(props.payload as Row)}
    >
      {render(props)}
    </g>
  );
}

