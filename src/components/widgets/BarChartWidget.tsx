/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { axisTickFormatter, categoryTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";
import { niceDomain, ratioRows, sortByTotal, stackPercent } from "../../logic/viz";

/** Rates (percent format, every value within ±1) keep a 100% ceiling. */
function percentLike(format: string | undefined, vals: number[]): boolean {
  return format === "percent" && vals.every((v) => Math.abs(v) <= 1);
}

import {
  axisMax,
  columnCurrency,
  columnFormat,
  isTimeColumn,
  monthOrDayTick,
  numeric,
  optionBool,
  optionString,
  pivotSeries,
  RowsTable,
  slotColor,
  useStableSlots,
  useTableView,
  VizLegend,
  VizTooltip,
  WidgetBodyState,
  clickableShape,
} from "./shared";

const BAR_MAX = 24;
const RADIUS = 4;

/**
 * `chart.bar@1` — magnitude by category (or time bucket). Bars are at most
 * 24px thick, grow from one baseline, square at the baseline with a 4px
 * rounded data end; adjacent bars keep a 2px surface gap. A single series is
 * slot 1; `options.colorBySign` uses the diverging pair (blue above zero, red
 * below) for polarity; `encoding.series` groups bars, one slot per series.
 *
 * `options.stack: true` stacks the series (2px surface gap between segments,
 * only the outermost segment rounded); `"percent"` stacks shares of each
 * bar's total. `options.orientation: "horizontal"` lays categories down the
 * y axis (rankings, long labels). `options.sort: "desc" | "asc"` orders the
 * categories by their total (non-time axes only).
 *
 * Rates: `options.ratio: { numerator, denominator }` names two summed
 * measures and each bar is Σ numerator / Σ denominator for its category (and
 * series), read as a percent unless `options.yFormat` says otherwise.
 *
 * Select: clicking a bar emits `select` with `{ "encoding.x": x }` (plus
 * `"encoding.series"` for grouped bars). When `selection["encoding.x"]` is set
 * the selected bar keeps full colour and the others are muted.
 */
export function BarChartWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const x = enc.x;
  const y = enc.y;
  const seriesCol = enc.series;
  const ratio = options?.ratio as { numerator?: string; denominator?: string } | undefined;
  const useRatio = Boolean(ratio?.numerator && ratio?.denominator);
  const yFormatRaw = (optionString(options, "yFormat") ?? (useRatio ? "percent" : columnFormat(data.columns, y))) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [y], options);
  const stackOpt = options?.stack;
  const stacked = Boolean(seriesCol) && (stackOpt === true || stackOpt === "percent");
  const percent = stacked && stackOpt === "percent";
  const horizontal = optionString(options, "orientation") === "horizontal";
  const sortOpt = optionString(options, "sort") as "asc" | "desc" | undefined;
  const yFormat = percent ? "percent" : yFormatRaw;
  const colorBySign = optionBool(options, "colorBySign");
  const legendPos = (optionString(options, "legend") ?? "bottom") as "bottom" | "right" | "none";
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selectedX = selection["encoding.x"];
  const hasSelection = selectedX !== undefined && selectedX !== null;
  const { tableView, toggle } = useTableView();

  const timeAxis = isTimeColumn(data.columns, x, data.rows);
  const queryOrdered = Boolean(spec.data?.orderBy?.length);
  const { rows: chartRows, keys } = useMemo(() => {
    if (!x || !y) return { rows: [] as Row[], keys: [] as string[] };
    const source = useRatio ? ratioRows(data.rows, seriesCol ? [x, seriesCol] : [x], ratio!.numerator!, ratio!.denominator!, y) : data.rows;
    // Category axes keep the query's order when the widget sorts its query (orderBy); time axes are sorted below.
    const p = seriesCol ? pivotSeries(source, x, y, seriesCol, undefined, !timeAxis && queryOrdered) : { data: source, keys: [y] };
    // Time buckets arrive in no particular order unless the query sorts them; a time axis must read left to right.
    let rows = timeAxis ? [...p.data].sort((a, b) => String(a[x]).localeCompare(String(b[x]))) : p.data;
    if (!timeAxis && sortOpt) rows = sortByTotal(rows, p.keys, sortOpt);
    if (percent) rows = stackPercent(rows, p.keys);
    return { rows, keys: p.keys };
  }, [data.rows, x, y, seriesCol, timeAxis, queryOrdered, sortOpt, percent, useRatio, ratio?.numerator, ratio?.denominator]); // eslint-disable-line react-hooks/exhaustive-deps

  const colorOf = useStableSlots(seriesCol ? keys : []);
  const valueMax = stacked && !percent ? stackedMax(chartRows, keys) : axisMax(chartRows, keys);
  const yTick = percent ? (v: unknown) => formatValue(v, "percent", { digits: 0 }) : axisTickFormatter(yFormat, valueMax, currency);
  // Round ticks that include 0 (bars encode length from zero): stacked bars span each row's negative and positive sums.
  const valueAxis = useMemo(() => {
    if (percent) return { domain: [0, 1] as [number, number], ticks: [0, 0.25, 0.5, 0.75, 1] };
    const vals: number[] = [0];
    for (const r of chartRows) {
      if (stacked) {
        let pos = 0;
        let neg = 0;
        for (const k of keys) {
          const v = numeric(r[k]) ?? 0;
          if (v >= 0) pos += v;
          else neg += v;
        }
        vals.push(pos, neg);
      } else {
        for (const k of keys) vals.push(numeric(r[k]) ?? 0);
      }
    }
    const nonNeg = vals.every((v) => v >= 0);
    const nonPos = vals.every((v) => v <= 0);
    return niceDomain(vals, 5, { min: nonNeg ? 0 : undefined, max: nonPos ? 0 : percentLike(yFormat, vals) ? 1 : undefined });
  }, [chartRows, keys, stacked, percent, yFormat]);
  // Horizontal bars need a row per category: 28px each (24px bar + gap), at least the slot height.
  const height = horizontal ? Math.max(minHeight ?? 200, chartRows.length * 28 + 40) : Math.max(minHeight ?? 260, 200);
  // Room for the widest tick ("OMR 230.7M" is ~10 characters at ~7px).
  const valueWidth = currency && currency !== "USD" ? 92 : 64;
  const categoryWidth = horizontal
    ? Math.min(190, Math.max(64, ...chartRows.map((r) => Math.min(22, String(r[x] ?? "").length) * 7.5 + 16)))
    : 0;
  const lastKey = keys[keys.length - 1];
  const showLegend = keys.length >= 2 && legendPos !== "none";

  if (!x || !y) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.x and encoding.y.</p>;
  }

  const fillFor = (key: string, row: Row): string => {
    if (seriesCol) return colorOf(key);
    if (colorBySign) return (numeric(row[key]) ?? 0) < 0 ? "var(--viz-neg)" : "var(--viz-pos)";
    return slotColor(0);
  };

  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    const row = props.payload[0]?.payload as Row;
    return (
      <VizTooltip
        title={timeAxis ? formatValue(props.label, "date") : String(props.label ?? "")}
        rows={props.payload.map((p) => ({
          key: seriesCol ? String(p.dataKey) : (spec.title ?? String(p.dataKey)),
          color: fillFor(String(p.dataKey), row),
          value: formatValue(p.value, yFormat, { signed: colorBySign, currency, digits: percent ? 1 : undefined }),
        }))}
      />
    );
  };

  return (
    <WidgetBodyState data={data} isEmpty={chartRows.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={seriesCol ? [x, seriesCol, y] : [x, y]}
          rows={data.rows}
          formats={{ [x]: timeAxis ? "date" : undefined, [y]: yFormatRaw }}
          currency={currency}
          isSelected={hasSelection ? (r) => String(r[x]) === String(selectedX) : undefined}
          onRowClick={selectable ? (r) => emit("select", { "encoding.x": r[x], ...(seriesCol ? { "encoding.series": r[seriesCol] } : {}) }) : undefined}
          maxRows={100}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div className={showLegend && legendPos === "right" ? "flex gap-4" : undefined}>
          <div className="min-w-0 flex-1" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartRows}
                layout={horizontal ? "vertical" : "horizontal"}
                // Horizontal bars put the value ticks along the bottom: room for half of the last label.
                margin={{ top: 8, right: horizontal ? Math.round(valueWidth / 2) : 8, bottom: 0, left: 0 }}
                barGap={2}
                barCategoryGap="20%"
              >
                <CartesianGrid vertical={horizontal} horizontal={!horizontal} strokeWidth={1} />
                {/* Recharts reads axes from its direct children (not fragments), so each axis is its own conditional. */}
                {horizontal ? (
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={yTick}
                    domain={valueAxis.domain}
                    ticks={valueAxis.ticks}
                    interval={0}
                  />
                ) : (
                  <XAxis
                    dataKey={x}
                    tickLine={false}
                    axisLine={{ strokeWidth: 1 }}
                    tickFormatter={timeAxis ? monthOrDayTick(chartRows, x) : categoryTickFormatter}
                    interval="preserveStartEnd"
                    minTickGap={12}
                    tickMargin={8}
                  />
                )}
                {horizontal ? (
                  <YAxis
                    type="category"
                    dataKey={x}
                    tickLine={false}
                    axisLine={{ strokeWidth: 1 }}
                    width={categoryWidth}
                    tickFormatter={(v) => truncate(categoryTickFormatter(v), 22)}
                    interval={0}
                  />
                ) : (
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={valueWidth}
                    tickFormatter={yTick}
                    // Bars encode length from zero, so the axis always includes 0 (also when every value is negative).
                    domain={valueAxis.domain}
                    ticks={valueAxis.ticks}
                    interval={0}
                  />
                )}
                <Tooltip content={tooltip} cursor={{ fill: "var(--cds-background-hover)" }} isAnimationActive={false} />
                {keys.map((k) => (
                  <Bar
                    key={k}
                    dataKey={k}
                    maxBarSize={BAR_MAX}
                    stackId={stacked ? "stack" : undefined}
                    shape={clickableShape(
                      (props: { payload?: unknown }) => barShape(props, horizontal, !stacked || k === lastKey, stacked),
                      selectable ? (row) => emit("select", { "encoding.x": row[x], ...(seriesCol ? { "encoding.series": k } : {}) }) : undefined,
                    )}
                    isAnimationActive={false}
                  >
                    {chartRows.map((row, i) => {
                      const muted = hasSelection && String(row[x]) !== String(selectedX);
                      return (
                        <Cell
                          key={i}
                          fill={fillFor(k, row)}
                          fillOpacity={muted ? "var(--viz-muted-opacity)" : 1}
                          stroke="var(--viz-surface)"
                          strokeWidth={0}
                          aria-label={`${String(row[x])}: ${formatValue(row[k], yFormat, { currency })}`}
                        />
                      );
                    })}
                  </Bar>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          {showLegend ? (
            <VizLegend position={legendPos === "right" ? "right" : "bottom"} items={keys.map((k) => ({ key: k, color: colorOf(k), shape: "rect" }))} />
          ) : null}
          {selectable ? (
            <p className="pt-1 type-helper-text-01 text-cds-text-helper">
              {hasSelection ? `Selected: ${String(selectedX)}. Click it again to clear.` : "Click a bar to filter the dashboard."}
            </p>
          ) : null}
        </div>
      )}
    </WidgetBodyState>
  );
}

function stackedMax(rows: Row[], keys: string[]): number {
  let m = 0;
  rows.forEach((r) => {
    let pos = 0;
    let neg = 0;
    keys.forEach((k) => {
      const v = numeric(r[k]) ?? 0;
      if (v >= 0) pos += v;
      else neg += v;
    });
    m = Math.max(m, pos, -neg);
  });
  return m;
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/**
 * Bar mark: square at the baseline with a 4px rounded data end; inner stack
 * segments stay square, and stacked segments are inset 1px on each side of the
 * value axis so neighbours keep a 2px surface gap.
 */
function barShape(props: unknown, horizontal: boolean, roundEnd: boolean, inset: boolean) {
  const p = props as { x?: number; y?: number; width?: number; height?: number; fill?: string; fillOpacity?: number | string; value?: unknown; className?: string };
  if (!horizontal) {
    if (!roundEnd || inset) {
      const top = (p.height ?? 0) < 0 ? (p.y ?? 0) + (p.height ?? 0) : (p.y ?? 0);
      const h = Math.abs(p.height ?? 0);
      const t = inset ? top + 1 : top;
      const hh = inset ? Math.max(0, h - 2) : h;
      if (roundEnd) return roundedEndBar({ ...p, y: t, height: hh });
      return <rect x={p.x} y={t} width={Math.max(0, p.width ?? 0)} height={hh} fill={p.fill} fillOpacity={p.fillOpacity as number | undefined} />;
    }
    return roundedEndBar(props);
  }
  // Horizontal: length along x; Recharts may hand a negative width for negative values.
  const rawW = p.width ?? 0;
  let left = rawW < 0 ? (p.x ?? 0) + rawW : (p.x ?? 0);
  let w = Math.abs(rawW);
  const y = p.y ?? 0;
  const h = p.height ?? 0;
  if (inset) {
    left += 1;
    w = Math.max(0, w - 2);
  }
  if (![left, w, y, h].every(Number.isFinite) || w <= 0 || h <= 0) return <g />;
  const v = Array.isArray(p.value) ? Number(p.value[1]) - Number(p.value[0]) : Number(p.value);
  if (!roundEnd) return <rect x={left} y={y} width={w} height={h} fill={p.fill} fillOpacity={p.fillOpacity as number | undefined} />;
  const r = Math.min(RADIUS, h / 2, w);
  const d =
    v < 0
      ? `M${left + w},${y} V${y + h} H${left + r} Q${left},${y + h} ${left},${y + h - r} V${y + r} Q${left},${y} ${left + r},${y} Z`
      : `M${left},${y} H${left + w - r} Q${left + w},${y} ${left + w},${y + r} V${y + h - r} Q${left + w},${y + h} ${left + w - r},${y + h} H${left} Z`;
  return <path d={d} fill={p.fill} fillOpacity={p.fillOpacity as number | undefined} className={p.className} />;
}

/** Square at the baseline, 4px rounded at the data end (top for positive, bottom for negative). */
function roundedEndBar(props: unknown) {
  const p = props as { x?: number; y?: number; width?: number; height?: number; fill?: string; fillOpacity?: number | string; value?: unknown; payload?: Row; dataKey?: string; className?: string };
  const x = p.x ?? 0;
  const w = p.width ?? 0;
  const rawH = p.height ?? 0;
  const top = rawH < 0 ? (p.y ?? 0) + rawH : (p.y ?? 0);
  const h = Math.abs(rawH);
  if (![x, w, top, h].every(Number.isFinite) || w <= 0 || h <= 0) return <g />;
  const v = Array.isArray(p.value) ? Number(p.value[1]) - Number(p.value[0]) : Number(p.value);
  const negative = v < 0;
  const r = Math.min(RADIUS, w / 2, h);
  const d = negative
    ? `M${x},${top} H${x + w} V${top + h - r} Q${x + w},${top + h} ${x + w - r},${top + h} H${x + r} Q${x},${top + h} ${x},${top + h - r} Z`
    : `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${top + h} Z`;
  return <path d={d} fill={p.fill} fillOpacity={p.fillOpacity as number | undefined} className={p.className} />;
}

/** Monthly buckets read as "Jan 2026"; daily ones as "Nov 7". */
