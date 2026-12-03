/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { axisTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";
import { niceDomain, toNum } from "../../logic/viz";

import {
  columnCurrency,
  columnFormat,
  OTHER_LABEL,
  optionBool,
  optionString,
  RowsTable,
  slotColor,
  useStableSlots,
  useTableView,
  VizLegend,
  VizTooltip,
  WidgetBodyState,
  clickableShape,
} from "./shared";

/** All-pairs forms cap at three named series (dataviz); the rest fold into Other. */
const MAX_SERIES = 4;
const LABEL_LIMIT = 15;

/**
 * `chart.scatter@1` — relationship between two measures, one dot per row.
 * `encoding.size` scales dot area (bubble), `encoding.series` colours dots by
 * a dimension (three named + Other), `encoding.label` names each dot in the
 * tooltip and, with `options.labels` and at most 15 dots, beside the dot.
 * `options.referenceLines: { x, y }` draws dashed guides (e.g. CPI = 1 and
 * SPI = 1 split a portfolio into quadrants). Dots are ≥ 8px with a 2px
 * surface ring so overlaps stay legible. `options.ratio: { numerator,
 * denominator }` makes each dot's y Σ numerator / Σ denominator (a rate
 * weighted by volume, e.g. repairs / joints shot), named by `encoding.y`.
 *
 * Select: clicking a dot emits `select` with `encoding.label` / `encoding.series`.
 */
export function ScatterChartWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const { x, y, size, series, label } = enc;
  const xFormat = (optionString(options, "xFormat") ?? columnFormat(data.columns, x)) as ValueFormat | undefined;
  const yFormat = (optionString(options, "yFormat") ?? columnFormat(data.columns, y)) as ValueFormat | undefined;
  const sizeFormat = columnFormat(data.columns, size);
  const currency = columnCurrency(data.columns, [x, y, size], options);
  const showLabels = optionBool(options, "labels");
  const refs = (options?.referenceLines ?? {}) as { x?: number; y?: number };
  const legendPos = (optionString(options, "legend") ?? "bottom") as "bottom" | "right" | "none";
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selectedLabel = selection["encoding.label"];
  const hasSelection = selectedLabel !== undefined && selectedLabel !== null;
  const { tableView, toggle } = useTableView();

  const ratio = options?.ratio as { numerator?: string; denominator?: string } | undefined;
  const { groups, keys, points } = useMemo(() => {
    if (!x || !y) return { groups: new Map<string, Row[]>(), keys: [] as string[], points: [] as Row[] };
    const rows =
      ratio?.numerator && ratio?.denominator
        ? data.rows.map((r) => {
            const den = toNum(r[ratio.denominator!]);
            return { ...r, [y]: den ? (toNum(r[ratio.numerator!]) ?? 0) / den : null };
          })
        : data.rows;
    const pts = rows.filter((r) => toNum(r[x]) !== null && toNum(r[y]) !== null).map((r) => ({ ...r, [x]: toNum(r[x]), [y]: toNum(r[y]) }));
    const counts = new Map<string, number>();
    pts.forEach((r) => {
      const k = series ? String(r[series] ?? "—") : "";
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    let names = [...counts.keys()];
    let folded = new Set<string>();
    if (names.length > MAX_SERIES) {
      const ranked = [...names].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0));
      folded = new Set(ranked.slice(MAX_SERIES - 1));
      names = names.filter((n) => !folded.has(n)).concat(OTHER_LABEL);
    }
    const g = new Map<string, Row[]>();
    pts.forEach((r) => {
      const raw = series ? String(r[series] ?? "—") : "";
      const k = folded.has(raw) ? OTHER_LABEL : raw;
      g.set(k, [...(g.get(k) ?? []), r]);
    });
    return { groups: g, keys: names, points: pts };
  }, [data.rows, x, y, series, ratio?.numerator, ratio?.denominator]); // eslint-disable-line react-hooks/exhaustive-deps

  const colorOf = useStableSlots(series ? keys : []);
  const height = Math.max(minHeight ?? 300, 220);
  const xMax = Math.max(0, ...points.map((p) => Math.abs(Number(p[x ?? ""]) || 0)));
  const yMax = Math.max(0, ...points.map((p) => Math.abs(Number(p[y ?? ""]) || 0)));
  const showLegend = Boolean(series) && keys.length >= 2 && legendPos !== "none";
  // Measures that never go negative keep a 0 floor; percentages keep a 100% ceiling.
  const bounds = (fmt: ValueFormat | undefined) => ({ min: 0, max: fmt === "percent" ? 1 : undefined });
  const xAxis = niceDomain([...points.map((p) => Number(p[x ?? ""])), ...(typeof refs.x === "number" ? [refs.x] : [])], 5, bounds(xFormat));
  const yAxis = niceDomain([...points.map((p) => Number(p[y ?? ""])), ...(typeof refs.y === "number" ? [refs.y] : [])], 5, bounds(yFormat));
  const labelDots = showLabels && Boolean(label) && points.length <= LABEL_LIMIT;

  if (!x || !y) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.x and encoding.y.</p>;
  }

  const name = (col: string | undefined) => data.columns.find((c) => c.name === col)?.name ?? col ?? "";
  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    const row = props.payload[0]?.payload as Row;
    const color = series ? colorOf(String(row[series] ?? "")) : slotColor(0);
    const rows = [
      { key: name(x), color, value: formatValue(row[x], xFormat, { currency }) },
      { key: name(y), color, value: formatValue(row[y], yFormat, { currency }) },
    ];
    if (size) rows.push({ key: name(size), color, value: formatValue(row[size], sizeFormat, { currency, compact: true }) });
    return <VizTooltip title={[label ? String(row[label] ?? "") : "", series ? String(row[series] ?? "") : ""].filter(Boolean).join(" · ") || spec.title || ""} rows={rows} />;
  };

  return (
    <WidgetBodyState data={data} isEmpty={points.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={[label, series, x, y, size].filter((c): c is string => Boolean(c))}
          rows={data.rows}
          formats={{ [x]: xFormat, [y]: yFormat, ...(size ? { [size]: sizeFormat } : {}) }}
          currency={currency}
          maxRows={100}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div className={showLegend && legendPos === "right" ? "flex gap-4" : undefined}>
          <div className="min-w-0 flex-1" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid strokeWidth={1} />
                <XAxis
                  type="number"
                  dataKey={x}
                  name={name(x)}
                  domain={xAxis.domain}
                  ticks={xAxis.ticks}
                  allowDataOverflow
                  tickLine={false}
                  axisLine={{ strokeWidth: 1 }}
                  tickFormatter={axisTickFormatter(xFormat, xMax, currency)}
                  tickMargin={8}
                  label={{ value: optionString(options, "xLabel") ?? name(x), position: "insideBottomRight", offset: -2, className: "type-label-01", fill: "var(--cds-text-secondary)" }}
                  height={44}
                />
                <YAxis
                  type="number"
                  dataKey={y}
                  name={name(y)}
                  domain={yAxis.domain}
                  ticks={yAxis.ticks}
                  allowDataOverflow
                  tickLine={false}
                  axisLine={false}
                  width={currency && currency !== "USD" ? 84 : 64}
                  tickFormatter={axisTickFormatter(yFormat, yMax, currency)}
                  label={{ value: optionString(options, "yLabel") ?? name(y), angle: -90, position: "insideLeft", className: "type-label-01", fill: "var(--cds-text-secondary)", style: { textAnchor: "middle" } }}
                />
                {size ? <ZAxis type="number" dataKey={size} range={[64, 576]} name={name(size)} /> : <ZAxis range={[80, 80]} />}
                {typeof refs.x === "number" ? (
                  <ReferenceLine x={refs.x} stroke="var(--viz-axis)" strokeDasharray="4 4" strokeWidth={1} ifOverflow="extendDomain" />
                ) : null}
                {typeof refs.y === "number" ? (
                  <ReferenceLine y={refs.y} stroke="var(--viz-axis)" strokeDasharray="4 4" strokeWidth={1} ifOverflow="extendDomain" />
                ) : null}
                <Tooltip content={tooltip} cursor={{ strokeDasharray: "3 3", stroke: "var(--viz-axis)" }} isAnimationActive={false} />
                {[...groups.entries()].map(([k, rows]) => (
                  <Scatter
                    key={k || "all"}
                    name={k || spec.title || "Points"}
                    data={rows}
                    fill={series ? colorOf(k) : slotColor(0)}
                    fillOpacity={0.85}
                    stroke="var(--viz-surface)"
                    strokeWidth={2}
                    isAnimationActive={false}
                    cursor={selectable ? "pointer" : undefined}
                    shape={clickableShape((props: { payload?: unknown }) => {
                      const p = props as { cx?: number; cy?: number; size?: number; fill?: string; payload?: Row };
                      const r = Math.max(4, Math.sqrt((p.size ?? 80) / Math.PI));
                      const muted = hasSelection && label && String(p.payload?.[label]) !== String(selectedLabel);
                      return (
                        <circle
                          cx={p.cx}
                          cy={p.cy}
                          r={r}
                          fill={p.fill}
                          fillOpacity={muted ? 0.25 : 0.85}
                          stroke="var(--viz-surface)"
                          strokeWidth={2}
                        />
                      );
                    }, selectable ? (row) => emit("select", {
                              ...(label ? { "encoding.label": row[label] } : {}),
                              ...(series ? { "encoding.series": row[series] } : {}),
                    }) : undefined)}
                  >
                    {labelDots && label ? (
                      <LabelList dataKey={label} position="right" offset={8} className="type-label-01" fill="var(--cds-text-secondary)" />
                    ) : null}
                  </Scatter>
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          {showLegend ? (
            <VizLegend position={legendPos === "right" ? "right" : "bottom"} items={keys.map((k) => ({ key: k, color: colorOf(k), shape: "rect" }))} />
          ) : null}
          {selectable ? (
            <p className="pt-1 type-helper-text-01 text-cds-text-helper">
              {hasSelection ? `Selected: ${String(selectedLabel)}. Click it again to clear.` : "Click a dot to filter the dashboard."}
            </p>
          ) : null}
        </div>
      )}
    </WidgetBodyState>
  );
}
