/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { formatValue, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";

import {
  columnCurrency,
  optionBool,
  columnFormat,
  numeric,
  optionString,
  OTHER_LABEL,
  RowsTable,
  useStableSlots,
  useTableView,
  VizLegend,
  VizTooltip,
  WidgetBodyState,
} from "./shared";

/** At most this many slices; the smallest fold into "Other". A pie of close values is unreadable. */
const MAX_SLICES = 6;

/**
 * `chart.pie@1` — part-to-whole at a glance (the dataviz method prefers a bar
 * or a segmented bar for comparing parts; the spec keeps the pie for a quick
 * share read). Slices are capped at 6 (the rest fold into "Other"), separated
 * by a 2px surface gap, with a legend and share labels in text ink on the
 * larger slices; the table view carries every value.
 *
 * `options.centerTotal: true` prints the total in the hole of the donut, with
 * `options.centerLabel` (default "Total") under it. `options.order` lists
 * categories in a fixed order (and colour slot) instead of largest first.
 *
 * Select: clicking a slice emits `select` with `{ "encoding.category": name }`
 * (and `"encoding.x"`, so specs written for bars work unchanged).
 */
export function PieChartWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const enc = spec.encoding ?? {};
  const cat = enc.category ?? enc.x;
  const val = enc.value ?? enc.y;
  const format = (optionString(spec.options, "format") ?? columnFormat(data.columns, val)) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [val], spec.options);
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selected = selection["encoding.category"] ?? selection["encoding.x"];
  const { tableView, toggle } = useTableView();
  const centerTotal = optionBool(spec.options, "centerTotal");
  const centerLabel = optionString(spec.options, "centerLabel") ?? "Total";
  const order = useMemo(() => (Array.isArray(spec.options?.order) ? (spec.options!.order as unknown[]).map(String) : []), [spec.options]);

  const slices = useMemo(() => {
    if (!cat || !val) return [] as { name: string; value: number }[];
    const all = data.rows
      .map((r: Row) => ({ name: String(r[cat] ?? "—"), value: numeric(r[val]) ?? 0 }))
      .filter((s) => s.value > 0)
      .sort((a, b) => {
        const ia = order.indexOf(a.name);
        const ib = order.indexOf(b.name);
        if (ia >= 0 || ib >= 0) return (ia < 0 ? Infinity : ia) - (ib < 0 ? Infinity : ib);
        return b.value - a.value;
      });
    if (all.length <= MAX_SLICES) return all;
    const head = all.slice(0, MAX_SLICES - 1);
    const rest = all.slice(MAX_SLICES - 1).reduce((s, x) => s + x.value, 0);
    return [...head, { name: OTHER_LABEL, value: rest }];
  }, [data.rows, cat, val, order]);

  const colorOf = useStableSlots(slices.map((s) => s.name));
  const total = slices.reduce((s, x) => s + x.value, 0);
  const height = Math.max(minHeight ?? 240, 200);

  if (!cat || !val) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.category and encoding.value.</p>;
  }

  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    const p = props.payload[0];
    const share = total ? formatValue((Number(p.value) || 0) / total, "percent", { digits: 1 }) : "—";
    return <VizTooltip title={String(p.name)} rows={[{ key: share, color: colorOf(String(p.name)), value: formatValue(p.value, format, { currency }) }]} />;
  };

  return (
    <WidgetBodyState data={data} isEmpty={slices.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable columns={[cat, val]} rows={data.rows} formats={{ [val]: format }} currency={currency} maxRows={100} className="pt-8" caption={spec.title} />
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-48 flex-1" style={{ height }}>
            {centerTotal ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
                <span className="type-heading-05 font-semibold tabular-nums text-cds-text-primary">{formatValue(total, format ?? "integer", { currency, compact: true })}</span>
                <span className="type-label-01 text-cds-text-secondary">{centerLabel}</span>
              </div>
            ) : null}
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip content={tooltip} isAnimationActive={false} />
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="55%"
                  outerRadius="90%"
                  paddingAngle={0}
                  stroke="var(--viz-surface)"
                  strokeWidth={2}
                  isAnimationActive={false}
                  labelLine={false}
                  label={shareLabel(total)}
                  onClick={
                    selectable
                      ? (s: { name?: string }) => {
                          if (!s?.name || s.name === OTHER_LABEL) return;
                          emit("select", { "encoding.category": s.name, "encoding.x": s.name });
                        }
                      : undefined
                  }
                  cursor={selectable ? "pointer" : undefined}
                >
                  {slices.map((s) => (
                    <Cell
                      key={s.name}
                      fill={colorOf(s.name)}
                      fillOpacity={selected != null && String(selected) !== s.name ? "var(--viz-muted-opacity)" : 1}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <VizLegend position="right" items={slices.map((s) => ({ key: s.name, color: colorOf(s.name), shape: "rect" }))} />
        </div>
      )}
    </WidgetBodyState>
  );
}

/** Share printed outside the larger slices only (>= 8%), in text ink. */
function shareLabel(total: number) {
  return function ShareLabel(props: { cx?: number; cy?: number; midAngle?: number; outerRadius?: number; value?: number }) {
    const { cx = 0, cy = 0, midAngle = 0, outerRadius = 0, value = 0 } = props;
    if (!total || value / total < 0.08) return null;
    const rad = Math.PI / 180;
    const r = outerRadius + 14;
    const x = cx + r * Math.cos(-midAngle * rad);
    const y = cy + r * Math.sin(-midAngle * rad);
    return (
      <text x={x} y={y} textAnchor={x > cx ? "start" : "end"} dominantBaseline="central" className="fill-cds-text-secondary type-label-01">
        {formatValue(value / total, "percent", { digits: 0 })}
      </text>
    );
  };
}
