/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { categoryTickFormatter, formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";
import { DIV_STEPS, heatBucket, heatGrid, heatKey, ratioRows, SEQ_STEPS, type HeatBucket } from "../../logic/viz";
import { cn } from "../../ui/cn";

import { columnCurrency, columnFormat, isTimeColumn, optionBool, optionNumber, optionString, RowsTable, useTableView, VizTooltip, WidgetBodyState } from "./shared";

const CELL_H = 26;
const MAX_X_LABELS = 12;

/** Swap the diverging poles (higher-is-worse measures read red above the midpoint). */
function flip(b: HeatBucket, reverse: boolean): HeatBucket {
  if (!reverse) return b;
  if (b.kind === "pos") return { kind: "neg", step: b.step };
  if (b.kind === "neg") return { kind: "pos", step: b.step };
  return b;
}

function bucketColor(b: HeatBucket): string {
  switch (b.kind) {
    case "seq":
      return `var(--viz-seq-${b.step})`;
    case "pos":
      return `var(--viz-div-pos-${b.step})`;
    case "neg":
      return `var(--viz-div-neg-${b.step})`;
    case "mid":
      return "var(--viz-div-mid)";
    default:
      return "transparent";
  }
}

/** Strong steps take the inverse ink (white on light surfaces, near-black on dark). */
function bucketInk(b: HeatBucket): string {
  if (b.kind === "seq") return b.step >= 4 ? "var(--viz-seq-ink-dark)" : "var(--viz-seq-ink-light)";
  if (b.kind === "pos" || b.kind === "neg") return b.step >= 3 ? "var(--viz-seq-ink-dark)" : "var(--viz-seq-ink-light)";
  return "var(--cds-text-primary)";
}

function xLabel(v: string, monthly: boolean): string {
  if (monthly) {
    const d = new Date(`${v.slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
  }
  return categoryTickFormatter(v);
}

/**
 * `chart.heatmap@1` — a measure over a grid of two dimensions (plant × month,
 * welder × week). `encoding.x` runs across (time sorts ascending), `encoding.y`
 * down in query order, `encoding.value` colours the cell: one-hue sequential by
 * default, or `options.scale: diverging` around `options.midpoint` (default 0)
 * for signed values. `options.labels` prints values in the cells. Cells keep a
 * 2px surface gap; empty cells show the surface. A scale legend reads the ends.
 * `options.reverse: true` swaps the diverging poles for measures where higher
 * is worse (road roughness, cost per meal): red above the midpoint, blue below.
 *
 * Rates: `options.ratio: { numerator, denominator }` names two summed
 * measures and colours each cell by Σ numerator / Σ denominator (the Query IR
 * cannot divide); `encoding.value` is then optional and the value reads as a
 * percent unless `options.format` says otherwise.
 *
 * Select: clicking a cell emits `select` with `encoding.x` and `encoding.y`.
 */
export function HeatmapWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const { x, y } = enc;
  const ratio = options?.ratio as { numerator?: string; denominator?: string } | undefined;
  const useRatio = Boolean(ratio?.numerator && ratio?.denominator);
  const value = useRatio ? (enc.value ?? "rate") : (enc.value ?? enc.color);
  const format = (optionString(options, "format") ?? (useRatio ? "percent" : columnFormat(data.columns, value))) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [value], options);
  const scale = optionString(options, "scale") === "diverging" ? "diverging" : "sequential";
  const midpoint = optionNumber(options, "midpoint") ?? 0;
  const reverse = scale === "diverging" && optionBool(options, "reverse");
  const labels = optionBool(options, "labels");
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selX = selection["encoding.x"];
  const selY = selection["encoding.y"];
  const hasSelection = selX != null || selY != null;
  const { tableView, toggle } = useTableView();
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: string; y: string; left: number; top: number } | null>(null);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setBoxWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tableView]);

  const timeX = isTimeColumn(data.columns, x, data.rows);
  const rows = useMemo(
    () => (useRatio && x && y && value ? ratioRows(data.rows, [x, y], ratio!.numerator!, ratio!.denominator!, value) : data.rows),
    [data.rows, useRatio, x, y, value, ratio?.numerator, ratio?.denominator], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const grid = useMemo(() => (x && y && value ? heatGrid(rows, x, y, value, timeX) : null), [rows, x, y, value, timeX]);
  const monthly = Boolean(grid && grid.xs.length > 1 && grid.xs.every((v) => /^\d{4}-\d{2}-01/.test(v)));
  // Cell width from the measured box (row labels take up to ~140px): values print only when a cell
  // can hold them, and x labels thin out to one per ~56px.
  const cellW = grid && boxWidth ? (boxWidth - 32 - Math.min(140, boxWidth * 0.35)) / Math.max(1, grid.xs.length) : 60;
  const every = grid ? Math.max(1, Math.ceil(grid.xs.length / MAX_X_LABELS), Math.ceil(56 / Math.max(1, cellW))) : 1;
  const showValues = labels && cellW >= 48;
  const domain = grid ? { min: optionNumber(options, "min") ?? grid.min, max: optionNumber(options, "max") ?? grid.max } : { min: 0, max: 0 };

  if (!x || !y || !value) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.x, encoding.y and encoding.value.</p>;
  }

  const fmt = (v: unknown) => formatValue(v, format, { currency, compact: format === "currency" || format === "integer" || format === "number" });
  const steps: HeatBucket[] =
    scale === "diverging"
      ? [
          ...Array.from({ length: DIV_STEPS }, (_, i) => ({ kind: "neg" as const, step: DIV_STEPS - i })),
          { kind: "mid" as const },
          ...Array.from({ length: DIV_STEPS }, (_, i) => ({ kind: "pos" as const, step: i + 1 })),
        ]
      : Array.from({ length: SEQ_STEPS }, (_, i) => ({ kind: "seq" as const, step: i + 1 }));

  return (
    <WidgetBodyState data={data} isEmpty={!grid || grid.cells.size === 0} minHeight={minHeight}>
      {toggle}
      {tableView || !grid ? (
        <RowsTable
          columns={useRatio ? [y, x, ratio!.numerator!, ratio!.denominator!, value] : [y, x, value]}
          rows={rows}
          formats={{ [x]: timeX ? "date" : undefined, [value]: format }}
          currency={currency}
          maxRows={200}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div ref={box} className="relative pr-8" onMouseLeave={() => setHover(null)}>
          <div
            className="grid gap-[2px]"
            style={{ gridTemplateColumns: `minmax(48px, min(140px, 35%)) repeat(${grid.xs.length}, minmax(0, 1fr))` }}
            role="grid"
            aria-label={spec.title ?? "Heatmap"}
          >
            {grid.ys.map((yv) => (
              <div key={yv} role="row" className="contents">
                <div role="rowheader" className="flex items-center truncate pr-2 type-label-01 text-cds-text-secondary" style={{ height: CELL_H, maxWidth: 160 }} title={yv}>
                  {yv}
                </div>
                {grid.xs.map((xv) => {
                  const v = grid.cells.get(heatKey(yv, xv));
                  const b = flip(heatBucket(v ?? null, domain, scale, midpoint), reverse);
                  const muted = hasSelection && !((selX == null || String(selX) === xv) && (selY == null || String(selY) === yv));
                  return (
                    <div
                      key={xv}
                      role="gridcell"
                      tabIndex={selectable ? 0 : -1}
                      aria-label={`${yv}, ${xLabel(xv, monthly)}: ${v === undefined ? "no data" : fmt(v)}`}
                      className={cn("viz-cell flex items-center justify-center overflow-hidden rounded-[2px] type-label-01 tabular-nums", selectable && "cursor-pointer")}
                      style={{
                        height: CELL_H,
                        background: v === undefined ? "var(--cds-layer-02)" : bucketColor(b),
                        color: bucketInk(b),
                        opacity: muted ? 0.35 : 1,
                      }}
                      onMouseEnter={(e) => {
                        const r = box.current?.getBoundingClientRect();
                        const c = e.currentTarget.getBoundingClientRect();
                        if (r) setHover({ x: xv, y: yv, left: c.left - r.left + c.width / 2, top: c.top - r.top });
                      }}
                      onFocus={(e) => {
                        const r = box.current?.getBoundingClientRect();
                        const c = e.currentTarget.getBoundingClientRect();
                        if (r) setHover({ x: xv, y: yv, left: c.left - r.left + c.width / 2, top: c.top - r.top });
                      }}
                      onBlur={() => setHover(null)}
                      onClick={selectable ? () => emit("select", { "encoding.x": xv, "encoding.y": yv }) : undefined}
                      onKeyDown={
                        selectable
                          ? (e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                emit("select", { "encoding.x": xv, "encoding.y": yv });
                              }
                            }
                          : undefined
                      }
                    >
                      {showValues && v !== undefined ? fmt(v) : null}
                    </div>
                  );
                })}
              </div>
            ))}
            <div aria-hidden />
            {grid.xs.map((xv, i) => (
              <div
                key={xv}
                aria-hidden
                // Thinned labels overhang their cell; when every column is labelled, category labels truncate to it.
                className={cn("pt-1 text-center type-label-01 text-cds-text-secondary whitespace-nowrap", !timeX && every === 1 ? "truncate px-0.5" : "overflow-visible")}
                title={timeX ? undefined : xv}
              >
                {i % every === 0 ? xLabel(xv, monthly) : ""}
              </div>
            ))}
          </div>
          {hover ? (
            <div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full pb-2" style={{ left: hover.left, top: hover.top }}>
              <VizTooltip
                title={`${hover.y} · ${xLabel(hover.x, monthly)}`}
                rows={[
                  {
                    key: value,
                    color: bucketColor(flip(heatBucket(grid.cells.get(heatKey(hover.y, hover.x)) ?? null, domain, scale, midpoint), reverse)),
                    value: grid.cells.has(heatKey(hover.y, hover.x)) ? formatValue(grid.cells.get(heatKey(hover.y, hover.x)), format, { currency }) : "No data",
                  },
                ]}
              />
            </div>
          ) : null}
          <div className="flex items-center gap-2 pt-3 type-label-01 text-cds-text-secondary" aria-label="Colour scale">
            <span className="tabular-nums">{fmt(domain.min)}</span>
            <div className="flex gap-[2px]">
              {steps.map((s, i) => (
                <span key={i} className="h-2.5 w-5 rounded-[2px]" style={{ background: bucketColor(flip(s, reverse)) }} />
              ))}
            </div>
            <span className="tabular-nums">{fmt(domain.max)}</span>
            {scale === "diverging" ? <span>· gray = {fmt(midpoint)}</span> : null}
          </div>
          {selectable ? (
            <p className="pt-1 type-helper-text-01 text-cds-text-helper">
              {hasSelection ? "Click the selected cell again to clear." : "Click a cell to filter the dashboard."}
            </p>
          ) : null}
        </div>
      )}
    </WidgetBodyState>
  );
}
