/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { axisTickFormatter, categoryTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";
import { niceDomain, parseSteps, stepsToRows, waterfallSteps, type WaterfallStep } from "../../logic/viz";

import { columnCurrency, columnFormat, optionString, RowsTable, useTableView, VizLegend, VizTooltip, WidgetBodyState, clickableShape } from "./shared";

const KIND_COLOR: Record<WaterfallStep["kind"], string> = {
  increase: "var(--viz-pos)",
  decrease: "var(--viz-neg)",
  total: "var(--viz-total)",
};
const KIND_LABEL: Record<WaterfallStep["kind"], string> = { increase: "Increase", decrease: "Decrease", total: "Total" };

/**
 * `chart.waterfall@1` — a bridge: how a starting level becomes an ending
 * level through signed changes (revenue → contribution, budget → forecast).
 * Rows are taken in query order (sort with `orderBy`); `encoding.category`
 * names each bar and `encoding.value` is the change, or the level for the
 * labels listed in `options.totals` (a total with a null value takes the
 * running level). Increases and decreases use the diverging pair, totals a
 * neutral gray; a dashed connector carries each level to the next bar.
 *
 * Wide form: `options.steps: [{ label, column?, negate?, total? }]` reads one
 * measure column per bar (summed over the result rows), e.g. a P&L row of
 * revenue and cost columns; costs stored positive take `negate: true`, and a
 * `total` without a column takes the running level. No encoding is needed.
 */
export function WaterfallChartWidget({ spec, data, emit, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const wide = parseSteps(options?.steps);
  const category = wide ? "step" : (enc.category ?? enc.x);
  const value = wide ? "value" : (enc.value ?? enc.y);
  const totals = wide ? wide.filter((s) => s.total).map((s) => s.label) : Array.isArray(options?.totals) ? (options.totals as unknown[]).map(String) : [];
  const measureCols = wide ? wide.map((s) => s.column).filter((c): c is string => Boolean(c)) : [value];
  const format = (optionString(options, "format") ?? columnFormat(data.columns, measureCols[0])) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, measureCols, options);
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const { tableView, toggle } = useTableView();

  const stepKey = JSON.stringify(options?.steps ?? null);
  const steps = useMemo(
    () => (category && value ? waterfallSteps(wide ? stepsToRows(data.rows, wide) : data.rows, category, value, totals) : []),
    [data.rows, category, value, totals.join("\u0000"), stepKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const height = Math.max(minHeight ?? 280, 220);
  const max = Math.max(0, ...steps.map((s) => Math.max(Math.abs(s.range[0]), Math.abs(s.range[1]))));
  // Round ticks over every step's range and zero, so a bridge that ends below zero keeps its axis.
  const axis = useMemo(() => {
    const vals = [0, ...steps.flatMap((s) => [s.range[0], s.range[1]])];
    return niceDomain(vals, 5, { min: vals.every((v) => v >= 0) ? 0 : undefined, max: vals.every((v) => v <= 0) ? 0 : undefined });
  }, [steps]);
  const kinds = (["increase", "decrease", "total"] as const).filter((k) => steps.some((s) => s.kind === k));

  if (!category || !value) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.category and encoding.value.</p>;
  }

  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    const s = props.payload[0]?.payload as WaterfallStep;
    return (
      <VizTooltip
        title={s.category}
        rows={[
          { key: KIND_LABEL[s.kind], color: KIND_COLOR[s.kind], value: formatValue(s.value, format, { currency, signed: s.kind !== "total" }) },
          ...(s.kind === "total" ? [] : [{ key: "Running level", color: "var(--viz-total)", value: formatValue(s.end, format, { currency }) }]),
        ]}
      />
    );
  };

  return (
    <WidgetBodyState data={data} isEmpty={steps.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={["category", "value", "end"]}
          cells={{ category: { label: wide ? "step" : category }, value: { label: wide ? "value" : value }, end: { label: "running level" } }}
          rows={steps as unknown as Record<string, unknown>[]}
          formats={{ value: format, end: format }}
          currency={currency}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div>
          <div style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={steps} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
                <CartesianGrid vertical={false} strokeWidth={1} />
                <XAxis
                  dataKey="category"
                  tickLine={false}
                  axisLine={{ strokeWidth: 1 }}
                  interval={0}
                  tickFormatter={(v) => {
                    const t = categoryTickFormatter(v);
                    return steps.length > 6 && t.length > 12 ? `${t.slice(0, 11)}…` : t;
                  }}
                  tickMargin={8}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={currency && currency !== "USD" ? 84 : 64}
                  tickFormatter={axisTickFormatter(format, max, currency)}
                  domain={axis.domain}
                  ticks={axis.ticks}
                  interval={0}
                />
                <ReferenceLine y={0} stroke="var(--viz-axis)" strokeWidth={1} />
                {steps.slice(0, -1).map((s, i) => (
                  <ReferenceLine
                    key={`c${i}`}
                    segment={[
                      { x: s.category, y: s.end },
                      { x: steps[i + 1].category, y: s.end },
                    ]}
                    stroke="var(--viz-axis)"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                    ifOverflow="visible"
                  />
                ))}
                <Tooltip content={tooltip} cursor={{ fill: "var(--cds-background-hover)" }} isAnimationActive={false} />
                <Bar
                  dataKey="range"
                  maxBarSize={48}
                  isAnimationActive={false}
                  shape={clickableShape(rangeBar, selectable ? (row) => emit("select", { "encoding.category": (row as unknown as WaterfallStep).category }) : undefined)}
                >
                  {steps.map((s, i) => (
                    <Cell key={i} fill={KIND_COLOR[s.kind]} aria-label={`${s.category}: ${formatValue(s.value, format, { currency })}`} />
                  ))}
                  <LabelList dataKey="value" content={(p: unknown) => stepLabel(p, steps, format)} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <VizLegend items={kinds.map((k) => ({ key: KIND_LABEL[k], color: KIND_COLOR[k], shape: "rect" }))} />
        </div>
      )}
    </WidgetBodyState>
  );
}

/**
 * Value label: above an increase or total, below a decrease, so it sits at the
 * bar's far end. Compact numbers without the currency code (the axis carries
 * it); skipped when the bar is too narrow to hold the text.
 */
function stepLabel(props: unknown, steps: WaterfallStep[], format: ValueFormat | undefined) {
  const p = props as { x?: number; y?: number; width?: number; height?: number; index?: number };
  const s = steps[p.index ?? -1];
  if (!s || p.x === undefined || p.y === undefined || !p.width) return null;
  const text = formatValue(s.value, format === "currency" ? "number" : format, { compact: true, signed: s.kind !== "total" });
  if (text.length * 6.5 > p.width + 24) return null;
  const h = p.height ?? 0;
  const top = h < 0 ? p.y + h : p.y;
  const bottom = top + Math.abs(h);
  const below = s.kind === "decrease";
  return (
    <text
      x={p.x + p.width / 2}
      y={below ? bottom + 14 : top - 6}
      textAnchor="middle"
      className="type-label-01 tabular-nums"
      fill="var(--cds-text-secondary)"
    >
      {text}
    </text>
  );
}

/** Range bar with 2px corners (a waterfall bar floats, so neither end is a baseline). */
function rangeBar(props: unknown) {
  const p = props as { x?: number; y?: number; width?: number; height?: number; fill?: string };
  const h = Math.abs(p.height ?? 0);
  const top = (p.height ?? 0) < 0 ? (p.y ?? 0) + (p.height ?? 0) : (p.y ?? 0);
  if (!p.width || h <= 0) return <g />;
  return <rect x={p.x} y={top} width={p.width} height={Math.max(1, h)} rx={2} ry={2} fill={p.fill} />;
}
