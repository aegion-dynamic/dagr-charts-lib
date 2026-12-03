/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleAlert, CircleCheck } from "lucide-react";

import { formatDelta, formatValue, type DeltaShow, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";
import { bullet, ratioRows, sparkPath, sparkSeries, toNum } from "../../logic/viz";
import { cn } from "../../ui/cn";

import { columnCurrency, optionBool, optionNumber, optionString, WidgetBodyState } from "./shared";

const SPARK_W = 160;
const SPARK_H = 28;

/**
 * `kpi@1` — a stat tile: the value (auto-compact when `options.compact`), and
 * an optional delta against the `compare` query (the renderer runs the shifted
 * copy and passes `compareData`). The title is the renderer's chrome.
 *
 * Delta colour = direction × whether up is good (up is good unless
 * `options.upIsGood === false`), always with an arrow icon and signed text so
 * it never relies on colour. `options.trendFromSign` colours the value itself
 * by its sign (e.g. daily P&L) — again with an icon.
 *
 * Trend: with `encoding.x` (a time column) the query returns a series; the
 * tile shows the last point and a sparkline of all points (current period
 * marked); `options.trendValue: sum` shows the total of the points instead
 * (a period total with its monthly shape). Target: `options.target` (number) or `options.targetColumn` adds a
 * bullet bar (value vs target tick) and a met / not met line with an icon;
 * `upIsGood: false` means at or below target is met.
 *
 * Rates: `options.ratio: { numerator, denominator }` names two summed measures
 * and the tile shows Σ numerator / Σ denominator (per point with `encoding.x`),
 * so a rate is weighted by volume instead of averaging monthly rates.
 */
export function KpiWidget({ spec, data, compareData }: WidgetProps) {
  const options = spec.options;
  const valueKey = spec.encoding?.value ?? "value";
  const format = optionString(options, "format") as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [valueKey], options);
  const compact = optionBool(options, "compact");
  const xKey = spec.encoding?.x;
  const ratio = options?.ratio as { numerator?: string; denominator?: string } | undefined;
  const rated = (rows: Row[]): Row[] =>
    ratio?.numerator && ratio?.denominator ? ratioRows(rows, xKey ? [xKey] : [], ratio.numerator, ratio.denominator, valueKey) : rows;
  const rows = rated(data.rows);
  const compareRows = compareData ? rated(compareData.rows) : undefined;
  const spark = xKey ? sparkSeries(rows, xKey, valueKey) : null;
  const sumTrend = optionString(options, "trendValue") === "sum";
  const seriesValue = (s: ReturnType<typeof sparkSeries>) => (sumTrend ? (s.points.length ? s.points.reduce((a, p) => a + p.v, 0) : null) : s.last);
  const current = spark ? seriesValue(spark) : rows[0]?.[valueKey];
  const previous = xKey && compareRows ? seriesValue(sparkSeries(compareRows, xKey, valueKey)) : compareRows?.[0]?.[valueKey];
  const targetColumn = optionString(options, "targetColumn");
  const lastRow = xKey ? [...rows].sort((a, b) => String(a[xKey]).localeCompare(String(b[xKey]))).at(-1) : rows[0];
  const target = optionNumber(options, "target") ?? (targetColumn ? toNum(lastRow?.[targetColumn]) : null) ?? null;
  const show = (spec.compare?.show ?? "percent") as DeltaShow;
  const delta = spec.compare && compareData?.status === "success" ? formatDelta(current, previous, show, format, currency) : null;
  const upIsGood = options?.upIsGood !== false;
  const trendFromSign = optionBool(options, "trendFromSign");
  const n = typeof current === "number" ? current : Number(current);
  const sign = Number.isFinite(n) ? Math.sign(n) : 0;
  const b = target !== null && Number.isFinite(n) ? bullet(n, target, upIsGood) : null;
  const sparkValues = spark?.points.map((p) => p.v) ?? [];

  return (
    <WidgetBodyState data={data} isEmpty={current === undefined || current === null} emptyText="No value for the current filters." minHeight={72}>
      <div className="flex flex-col gap-1">
        <p
          className={cn(
            "flex items-center gap-1 type-heading-05 font-semibold text-cds-text-primary",
            trendFromSign && sign > 0 && "text-cds-support-success",
            trendFromSign && sign < 0 && "text-cds-support-error",
          )}
        >
          {trendFromSign && sign !== 0 ? (
            sign > 0 ? (
              <ArrowUpRight className="size-5 shrink-0" aria-label="positive" />
            ) : (
              <ArrowDownRight className="size-5 shrink-0" aria-label="negative" />
            )
          ) : null}
          <span>{formatValue(current, format, { compact, signed: trendFromSign, currency })}</span>
        </p>
        {spec.compare ? (
          delta ? (
            <p
              className={cn(
                "flex items-center gap-1 type-label-01",
                delta.direction === "flat" && "text-cds-text-secondary",
                delta.direction !== "flat" &&
                  ((delta.direction === "up") === upIsGood ? "text-cds-support-success" : "text-cds-support-error"),
              )}
            >
              {delta.direction === "up" ? (
                <ArrowUpRight className="size-3.5" aria-hidden />
              ) : delta.direction === "down" ? (
                <ArrowDownRight className="size-3.5" aria-hidden />
              ) : (
                <ArrowRight className="size-3.5" aria-hidden />
              )}
              <span className="tabular-nums">{delta.text}</span>
              <span className="text-cds-text-secondary">vs {compareLabel(spec.compare.shift.by)}</span>
            </p>
          ) : compareData?.status === "loading" ? (
            <p className="type-label-01 text-cds-text-helper">Comparing…</p>
          ) : (
            <p className="type-label-01 text-cds-text-helper">No comparison value</p>
          )
        ) : null}
        {b && target !== null ? (
          <div className="flex flex-col gap-1 pt-1">
            <div
              className="relative h-2.5 w-full"
              role="img"
              aria-label={`${formatValue(current, format, { currency })} against a target of ${formatValue(target, format, { currency })}`}
            >
              <div className="absolute inset-x-0 top-[3px] h-1 rounded-full bg-cds-layer-accent-01" />
              <div className="absolute left-0 top-[2px] h-1.5 rounded-[2px]" style={{ width: `${b.valueAt * 100}%`, background: "var(--viz-1)" }} />
              <div className="absolute top-0 h-2.5 w-0.5 -translate-x-1/2 bg-cds-text-primary" style={{ left: `${b.targetAt * 100}%` }} />
            </div>
            <p className={cn("flex items-center gap-1 type-label-01", b.met ? "text-cds-support-success" : "text-cds-text-secondary")}>
              {b.met ? <CircleCheck className="size-3.5 shrink-0" aria-hidden /> : <CircleAlert className="size-3.5 shrink-0 text-cds-support-warning" aria-hidden />}
              <span>{b.met ? "Target met" : "Below target"}</span>
              <span className="text-cds-text-secondary tabular-nums">· target {formatValue(target, format, { compact, currency })}</span>
            </p>
          </div>
        ) : null}
        {sparkValues.length > 1 ? (
          <svg
            width={SPARK_W}
            height={SPARK_H}
            viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
            className="mt-1 max-w-full overflow-visible"
            role="img"
            aria-label={`Trend over ${sparkValues.length} periods, from ${formatValue(spark?.first, format, { compact: true, currency })} to ${formatValue(spark?.last, format, { compact: true, currency })}`}
          >
            <polyline points={sparkPath(sparkValues, SPARK_W, SPARK_H)} fill="none" stroke="var(--cds-border-strong-01)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {(() => {
              const pts = sparkPath(sparkValues, SPARK_W, SPARK_H).split(" ");
              const [cx, cy] = (pts.at(-1) ?? "0,0").split(",").map(Number);
              return <circle cx={cx} cy={cy} r={3} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={2} />;
            })()}
          </svg>
        ) : null}
      </div>
    </WidgetBodyState>
  );
}

/** "-1d" → "previous day", "-1m" → "previous month", "-7d" → "7 days earlier". */
export function compareLabel(by: string): string {
  const m = /^-?(\d+)([dwmqy])$/.exec(by.trim());
  if (!m) return by;
  const n = Number(m[1]);
  const unit = { d: "day", w: "week", m: "month", q: "quarter", y: "year" }[m[2] as "d" | "w" | "m" | "q" | "y"];
  return n === 1 ? `previous ${unit}` : `${n} ${unit}s earlier`;
}
