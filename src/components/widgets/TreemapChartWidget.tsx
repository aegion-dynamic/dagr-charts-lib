/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";
import { ResponsiveContainer, Tooltip, Treemap, type TooltipContentProps } from "recharts";
import type { NameType, ValueType } from "recharts/types/component/DefaultTooltipContent";

import { formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";
import { treemapNodes, type TreeNode } from "../../logic/viz";

import { columnCurrency, columnFormat, optionString, RowsTable, slotColor, useStableSlots, useTableView, VizLegend, VizTooltip, WidgetBodyState } from "./shared";

/** Yellow (slot 4) takes near-black ink; every other categorical fill takes white. */
const YELLOW = slotColor(3);

interface TileProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  depth?: number;
  name?: string;
  value?: number;
  group?: string;
  nested: boolean;
  colorOf: (group: string) => string;
  fmt: (v: unknown) => string;
}

function Tile({ x = 0, y = 0, width = 0, height = 0, depth = 0, name = "", value, group = "", nested, colorOf, fmt }: TileProps) {
  if (width <= 0 || height <= 0 || depth === 0) return <g />;
  if (nested && depth === 1) {
    // Group outline: a thicker surface gap separates groups.
    return <rect x={x} y={y} width={width} height={height} fill="none" stroke="var(--viz-surface)" strokeWidth={4} />;
  }
  const fill = nested ? colorOf(group) : slotColor(0);
  const ink = fill === YELLOW ? "#0b0b0b" : "#ffffff";
  const showName = width > 56 && height > 22;
  const valueText = fmt(value);
  const showValue = height > 40 && valueText.length * 7 <= width - 12;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={2} fill={fill} stroke="var(--viz-surface)" strokeWidth={2} />
      {showName ? (
        <text x={x + 6} y={y + 16} fill={ink} className="type-label-01" style={{ pointerEvents: "none" }}>
          {name.length * 7 > width - 12 ? `${name.slice(0, Math.max(1, Math.floor((width - 12) / 7) - 1))}…` : name}
        </text>
      ) : null}
      {showValue ? (
        <text x={x + 6} y={y + 32} fill={ink} className="type-label-01 tabular-nums" style={{ pointerEvents: "none", opacity: 0.85 }}>
          {valueText}
        </text>
      ) : null}
    </g>
  );
}

/**
 * `chart.treemap@1` — part-to-whole for many parts, optionally grouped:
 * `encoding.category` is the tile, `encoding.value` its area (non-positive
 * values are dropped), `encoding.series` the parent group that sets the hue
 * (seven named groups + Other). Without a group every tile is slot 1. Tiles
 * keep a 2px surface gap, groups 4px; names and values print when the tile is
 * big enough, the rest is in the tooltip and the table view.
 */
export function TreemapChartWidget({ spec, data, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const category = enc.category ?? enc.label;
  const value = enc.value ?? enc.size;
  const parent = enc.series;
  const format = (optionString(options, "format") ?? columnFormat(data.columns, value)) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [value], options);
  const { tableView, toggle } = useTableView();
  const nodes = useMemo(() => (category && value ? treemapNodes(data.rows, category, value, parent) : []), [data.rows, category, value, parent]);
  const colorOf = useStableSlots(parent ? nodes.map((n) => n.name) : []);
  const total = nodes.reduce((s, n) => s + n.value, 0);
  const height = Math.max(minHeight ?? 300, 220);
  const fmt = (v: unknown) => formatValue(v, format, { currency, compact: true });

  if (!category || !value) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.category and encoding.value.</p>;
  }

  const tooltip = (props: TooltipContentProps<ValueType, NameType>) => {
    if (!props.active || !props.payload?.length) return null;
    const n = props.payload[0]?.payload as TreeNode & { depth?: number };
    if (!n || (parent && n.depth === 1)) return null;
    const color = parent ? colorOf(n.group) : slotColor(0);
    return (
      <VizTooltip
        title={parent ? `${n.group} · ${n.name}` : n.name}
        rows={[
          { key: value, color, value: formatValue(n.value, format, { currency }) },
          { key: "share of total", color, value: total ? formatValue(n.value / total, "percent", { digits: 1 }) : "—" },
        ]}
      />
    );
  };

  return (
    <WidgetBodyState data={data} isEmpty={nodes.length === 0} minHeight={height}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={[parent, category, value].filter((c): c is string => Boolean(c))}
          rows={data.rows}
          formats={{ [value]: format }}
          currency={currency}
          maxRows={200}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div className="pr-8">
          <div style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              <Treemap
                data={nodes as unknown as Record<string, unknown>[]}
                dataKey="value"
                nameKey="name"
                isAnimationActive={false}
                aspectRatio={4 / 3}
                content={<Tile nested={Boolean(parent)} colorOf={colorOf} fmt={fmt} />}
              >
                <Tooltip content={tooltip} isAnimationActive={false} />
              </Treemap>
            </ResponsiveContainer>
          </div>
          {parent && nodes.length >= 2 ? <VizLegend items={nodes.map((n) => ({ key: n.name, color: colorOf(n.name), shape: "rect" }))} /> : null}
        </div>
      )}
    </WidgetBodyState>
  );
}
