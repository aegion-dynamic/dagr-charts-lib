/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { axisTickFormatter, categoryTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";

import {
  axisMax,
  columnCurrency,
  columnFormat,
  isTimeColumn,
  monthOrDayTick,
  optionString,
  pivotSeries,
  RowsTable,
  useStableSlots,
  useTableView,
  VizLegend,
  VizTooltip,
  WidgetBodyState,
} from "./shared";

/**
 * `chart.line@1` and `chart.area@1` — change over time (or across an ordered
 * dimension). One y scale only: `options.secondary` adds a second measure
 * column on the same axis (it must share the unit, as portfolio vs benchmark
 * returns do); a different unit belongs in a second chart.
 *
 * Marks: 2px lines, round joins; area fill is the series hue at ~10%; the last
 * point carries an 8px end-dot with a 2px surface ring; hairline horizontal
 * grid. Legend for 2+ series, direct end labels when there are at most 3.
 *
 * Brush: drag across the plot to select an x range; on release it emits
 * `brush` with `{ "encoding.x": [from, to] }` (sorted). The renderer turns it
 * into the target param (a date range for time axes).
 */
export function SeriesChartWidget({ spec, data, emit, minHeight, variant }: WidgetProps & { variant: "line" | "area" }) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const x = enc.x;
  const y = enc.y;
  const seriesCol = enc.series;
  const secondary = optionString(options, "secondary");
  const legendPos = (optionString(options, "legend") ?? "bottom") as "bottom" | "right" | "none";
  const yFormat = (optionString(options, "yFormat") ?? columnFormat(data.columns, y)) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [y, secondary], options);
  const brushable = (spec.interactions ?? []).some((i) => i.event === "brush");
  const { tableView, toggle } = useTableView();

  const { rows: chartRows, keys } = useMemo(() => {
    if (!x || !y) return { rows: [], keys: [] as string[] };
    if (seriesCol) {
      const p = pivotSeries(data.rows, x, y, seriesCol);
      return { rows: p.data, keys: p.keys };
    }
    const ks = [y, ...(secondary ? [secondary] : [])];
    const sorted = [...data.rows].sort((a, b) => String(a[x]).localeCompare(String(b[x])));
    return { rows: sorted, keys: ks };
  }, [data.rows, x, y, seriesCol, secondary]);

  const colorOf = useStableSlots(keys);
  const timeAxis = isTimeColumn(data.columns, x, data.rows);
  const max = axisMax(chartRows, keys);
  const yTick = axisTickFormatter(yFormat, max, currency);
  const [drag, setDrag] = useState<{ from?: string; to?: string }>({});
  const height = Math.max(minHeight ?? 260, 200);
  const showLegend = keys.length >= 2 && legendPos !== "none";
  const directLabels = keys.length >= 2 && keys.length <= 3;
  const lastIndex = chartRows.length - 1;

  const Chart = variant === "area" ? AreaChart : LineChart;

  function finishBrush() {
    if (brushable && drag.from !== undefined && drag.to !== undefined && drag.from !== drag.to) {
      const [a, b] = [drag.from, drag.to].sort();
      emit("brush", { "encoding.x": [a, b] });
    }
    setDrag({});
  }

  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    return (
      <VizTooltip
        title={timeAxis ? formatValue(props.label, "date") : String(props.label ?? "")}
        rows={props.payload
          .filter((p) => p.value !== null && p.value !== undefined)
          .map((p) => ({ key: String(p.dataKey), color: colorOf(String(p.dataKey)), value: formatValue(p.value, yFormat, { currency }) }))}
      />
    );
  };

  if (!x || !y) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.x and encoding.y.</p>;
  }

  return (
    <WidgetBodyState data={data} isEmpty={chartRows.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={seriesCol ? [x, seriesCol, y] : [x, ...keys]}
          rows={seriesCol ? data.rows : chartRows}
          formats={Object.fromEntries([[x, timeAxis ? "date" : undefined], ...keys.map((k) => [k, yFormat]), [y, yFormat]])}
          currency={currency}
          maxRows={100}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div className={showLegend && legendPos === "right" ? "flex gap-4" : undefined}>
          <div className="min-w-0 flex-1" style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              <Chart
                data={chartRows}
                margin={{ top: 8, right: directLabels ? 72 : 16, bottom: 0, left: 0 }}
                onMouseDown={(s) => brushable && s?.activeLabel !== undefined && setDrag({ from: String(s.activeLabel) })}
                onMouseMove={(s) => brushable && drag.from !== undefined && s?.activeLabel !== undefined && setDrag((d) => ({ ...d, to: String(s.activeLabel) }))}
                onMouseUp={finishBrush}
                onMouseLeave={() => drag.from !== undefined && setDrag({})}
                style={brushable ? { cursor: "crosshair", userSelect: "none" } : undefined}
              >
                <CartesianGrid vertical={false} strokeWidth={1} />
                <XAxis
                  dataKey={x}
                  tickLine={false}
                  axisLine={{ strokeWidth: 1 }}
                  tickFormatter={timeAxis ? monthOrDayTick(chartRows, x) : categoryTickFormatter}
                  minTickGap={24}
                  tickMargin={8}
                />
                <YAxis tickLine={false} axisLine={false} width={currency && currency !== "USD" ? 84 : 64} tickFormatter={yTick} />
                <Tooltip
                  content={tooltip}
                  cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
                  isAnimationActive={false}
                />
                {keys.map((k) =>
                  variant === "area" ? (
                    <Area
                      key={k}
                      type="monotone"
                      dataKey={k}
                      stroke={colorOf(k)}
                      strokeWidth={2}
                      fill={colorOf(k)}
                      fillOpacity={0.1}
                      connectNulls
                      dot={false}
                      activeDot={{ r: 5, stroke: "var(--viz-surface)", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      {directLabels ? <LabelList dataKey={k} content={endLabel(k, lastIndex)} /> : null}
                    </Area>
                  ) : (
                    <Line
                      key={k}
                      type="monotone"
                      dataKey={k}
                      stroke={colorOf(k)}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      connectNulls
                      dot={endDot(colorOf(k), lastIndex)}
                      activeDot={{ r: 5, stroke: "var(--viz-surface)", strokeWidth: 2 }}
                      isAnimationActive={false}
                    >
                      {directLabels ? <LabelList dataKey={k} content={endLabel(k, lastIndex)} /> : null}
                    </Line>
                  ),
                )}
                {drag.from !== undefined && drag.to !== undefined ? (
                  <ReferenceArea x1={drag.from} x2={drag.to} fill="var(--viz-axis)" fillOpacity={0.12} strokeOpacity={0} />
                ) : null}
              </Chart>
            </ResponsiveContainer>
          </div>
          {showLegend ? (
            <VizLegend position={legendPos === "right" ? "right" : "bottom"} items={keys.map((k) => ({ key: k, color: colorOf(k), shape: "line" }))} />
          ) : null}
          {brushable ? (
            <p className="pt-1 type-helper-text-01 text-cds-text-helper">Drag across the chart to filter the dashboard to that range.</p>
          ) : null}
        </div>
      )}
    </WidgetBodyState>
  );
}

/** Only the last point gets a dot: 8px, series colour, 2px surface ring. */
function endDot(color: string, lastIndex: number) {
  return function EndDot(props: { cx?: number; cy?: number; index?: number; value?: unknown }) {
    if (props.index !== lastIndex || props.cx === undefined || props.cy === undefined || props.value == null) {
      return <g key={`d-${props.index}`} />;
    }
    return <circle key={`d-${props.index}`} cx={props.cx} cy={props.cy} r={4} fill={color} stroke="var(--viz-surface)" strokeWidth={2} />;
  };
}

/** Direct label at the line's end: the series name in text ink (never the series colour). */
function endLabel(name: string, lastIndex: number) {
  return function EndLabel(props: { x?: number | string; y?: number | string; index?: number; value?: unknown }) {
    if (props.index !== lastIndex || props.value == null) return null;
    return (
      <text x={Number(props.x) + 8} y={Number(props.y)} dy={4} className="fill-cds-text-secondary type-label-01">
        {name}
      </text>
    );
  };
}

export function LineChartWidget(props: WidgetProps) {
  return <SeriesChartWidget {...props} variant="line" />;
}

export function AreaChartWidget(props: WidgetProps) {
  return <SeriesChartWidget {...props} variant="area" />;
}
