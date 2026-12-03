/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo } from "react";

import { formatValue, type ValueFormat } from "../../logic/format";
import type { WidgetProps } from "../contract";
import { cn } from "../../ui/cn";

import { columnCurrency, numeric, optionBool, optionString, slotColor, WidgetBodyState } from "./shared";

/**
 * `stat.strip@1` — a row of counts by category in one bordered strip (stages
 * of a lifecycle, statuses): a coloured dot and label, the value, and its
 * share of the total. `encoding.category` and `encoding.value` bind the
 * columns; values of the same category are summed. `options.order` fixes the
 * order (and the colour slot) of known categories — the rest follow by size;
 * listed categories with no rows show as 0 so the strip keeps its shape.
 * `options.showShare: false` hides the share.
 */
export function StatStripWidget({ spec, data, emit, selection }: WidgetProps) {
  const options = spec.options;
  const cat = spec.encoding?.category ?? spec.encoding?.x;
  const val = spec.encoding?.value ?? spec.encoding?.y;
  const format = (optionString(options, "format") ?? "integer") as ValueFormat;
  const currency = columnCurrency(data.columns, [val], options);
  const showShare = options?.showShare === undefined ? true : optionBool(options, "showShare");
  const order = useMemo(() => (Array.isArray(options?.order) ? (options!.order as unknown[]).map(String) : []), [options]);
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selected = selection["encoding.category"];

  const items = useMemo(() => {
    if (!cat || !val) return [] as { name: string; value: number }[];
    const sums = new Map<string, number>(order.map((o) => [o, 0]));
    for (const r of data.rows) {
      const k = String(r[cat] ?? "—");
      sums.set(k, (sums.get(k) ?? 0) + (numeric(r[val]) ?? 0));
    }
    const known = order.map((name) => ({ name, value: sums.get(name) ?? 0 }));
    const rest = [...sums].filter(([k]) => !order.includes(k)).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
    return [...known, ...rest];
  }, [data.rows, cat, val, order]);

  if (!cat || !val) {
    return <p className="type-body-compact-01 text-cds-text-error">This strip needs encoding.category and encoding.value.</p>;
  }
  const total = items.reduce((s, x) => s + x.value, 0);

  return (
    <WidgetBodyState data={data} isEmpty={items.length === 0} minHeight={72}>
      <ul className="grid divide-x divide-cds-border-subtle-01 border border-cds-border-subtle-01" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it, i) => {
          const share = total ? it.value / total : 0;
          const muted = selected != null && String(selected) !== it.name;
          return (
            <li key={it.name}>
              <button
                type="button"
                disabled={!selectable}
                onClick={() => emit("select", { "encoding.category": it.name, "encoding.x": it.name })}
                className={cn("flex w-full flex-col items-start gap-1 px-3 py-2 text-left disabled:cursor-default", muted && "opacity-40", selectable && "hover:bg-cds-layer-hover-01")}
              >
                <span className="flex items-center gap-1.5 type-label-01 uppercase tracking-wide text-cds-text-secondary">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: slotColor(i) }} aria-hidden />
                  {it.name}
                </span>
                <span className="flex items-baseline gap-1">
                  <span className="type-heading-04 font-semibold tabular-nums text-cds-text-primary">{formatValue(it.value, format, { currency, compact: true })}</span>
                  {showShare ? <span className="type-label-01 tabular-nums text-cds-text-secondary">({formatValue(share, "percent", { digits: 0 })})</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </WidgetBodyState>
  );
}
