/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";

import { formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";
import { funnelSteps, parseSteps, stepsToRows } from "../../logic/viz";
import { cn } from "../../ui/cn";

import { columnCurrency, columnFormat, optionString, RowsTable, slotColor, useTableView, WidgetBodyState } from "./shared";

/**
 * `chart.funnel@1` — ordered stages narrowing toward an outcome (enquiry →
 * tender → won; applicants → hired). Stages are taken in query order (sort
 * with `orderBy` on a stage-order column); `encoding.category` names a stage
 * and `encoding.value` sizes it. Each bar is centred and scaled to the widest
 * stage, in one hue, with the value and the conversion from the previous stage
 * printed beside it (`options.show: "first"` shows conversion from the first
 * stage instead). Wide form: `options.steps: [{ label, column }]` takes one
 * measure column per stage, summed over the result rows.
 *
 * Select: clicking a stage emits `select` with `encoding.category`.
 */
export function FunnelChartWidget({ spec, data, emit, selection }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const wide = parseSteps(options?.steps);
  const category = wide ? "step" : (enc.category ?? enc.x);
  const value = wide ? "value" : (enc.value ?? enc.y);
  const measureCols = wide ? wide.map((s) => s.column).filter((c): c is string => Boolean(c)) : [value];
  const format = (optionString(options, "format") ?? columnFormat(data.columns, measureCols[0])) as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, measureCols, options);
  const stepKey = JSON.stringify(options?.steps ?? null);
  const fromFirst = optionString(options, "show") === "first";
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selected = selection["encoding.category"];
  const { tableView, toggle } = useTableView();
  const steps = useMemo(
    () => (category && value ? funnelSteps(wide ? stepsToRows(data.rows, wide) : data.rows, category, value) : []),
    [data.rows, category, value, stepKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!category || !value) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.category and encoding.value.</p>;
  }

  return (
    <WidgetBodyState data={data} isEmpty={steps.length === 0}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={["category", "value", "fromPrevious", "fromFirst"]}
          cells={{ category: { label: wide ? "stage" : category }, value: { label: wide ? "value" : value }, fromPrevious: { label: "from previous", format: "percent" }, fromFirst: { label: "from first", format: "percent" } }}
          rows={steps as unknown as Record<string, unknown>[]}
          formats={{ value: format }}
          currency={currency}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <ol className="flex flex-col gap-[2px] pr-8" aria-label={spec.title ?? "Funnel"}>
          {steps.map((s, i) => {
            const conv = fromFirst ? s.fromFirst : s.fromPrevious;
            const muted = selected != null && String(selected) !== s.category;
            return (
              <li
                key={s.category}
                className={cn("grid grid-cols-[minmax(72px,9rem)_1fr_minmax(96px,auto)] items-center gap-3", selectable && "cursor-pointer")}
                onClick={selectable ? () => emit("select", { "encoding.category": s.category }) : undefined}
                onKeyDown={
                  selectable
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          emit("select", { "encoding.category": s.category });
                        }
                      }
                    : undefined
                }
                tabIndex={selectable ? 0 : undefined}
              >
                <span className="truncate type-label-01 text-cds-text-secondary" title={s.category}>
                  {s.category}
                </span>
                <span className="flex h-7 items-center justify-center" aria-hidden>
                  <span
                    className="h-full rounded-[4px] transition-opacity"
                    style={{ width: `${Math.max(1, s.width * 100)}%`, background: slotColor(0), opacity: muted ? 0.35 : 1 }}
                  />
                </span>
                <span className="flex items-baseline gap-2 whitespace-nowrap">
                  <span className="type-body-compact-01 font-semibold tabular-nums text-cds-text-primary">
                    {formatValue(s.value, format, { currency, compact: s.value >= 10_000 })}
                  </span>
                  {i > 0 && conv !== null ? (
                    <span className="type-label-01 tabular-nums text-cds-text-secondary">{formatValue(conv, "percent", { digits: conv < 0.1 ? 1 : 0 })}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
          <li className="pt-1 type-helper-text-01 text-cds-text-helper">
            Percent = conversion from the {fromFirst ? "first" : "previous"} stage.
            {selectable ? (selected != null ? " Click the selected stage again to clear." : " Click a stage to filter the dashboard.") : ""}
          </li>
        </ol>
      )}
    </WidgetBodyState>
  );
}
