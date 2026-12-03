/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useState } from "react";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Button } from "../../ui/button";
import { Calendar } from "../../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import {
  DATE_RANGE_PRESET_LABEL,
  formatDateRange,
  isoDate,
  resolveDatePreset,
  type DateRangePreset,
} from "../../logic/format";
import type { DateRangeValue, WidgetProps } from "../contract";
import { cn } from "../../ui/cn";

import { optionString } from "./shared";

const DEFAULT_PRESETS: DateRangePreset[] = ["last7d", "last30d", "last90d", "ytd", "custom"];

function asRange(v: unknown): DateRangeValue | null {
  if (v && typeof v === "object" && "start" in v && "end" in v) return v as DateRangeValue;
  return null;
}

/**
 * `filter.dateRange@1` — writes `spec.param` as a concrete `{ start, end, preset }`
 * (ISO dates, inclusive). Presets are rows in a menu with the selection marked
 * by a check; the custom range sits behind a hairline in the footer and opens
 * a two-month range calendar. Presets come from `options.presets`.
 */
export function FilterDateRangeWidget({ spec, params, setParam }: WidgetProps) {
  const param = spec.param ?? "";
  const label = optionString(spec.options, "label") ?? spec.title ?? "Date range";
  const presets = (Array.isArray(spec.options?.presets) ? (spec.options.presets as DateRangePreset[]) : DEFAULT_PRESETS).filter(
    (p) => p in DATE_RANGE_PRESET_LABEL,
  );
  const current = asRange(params[param]);
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange | undefined>(
    current ? { from: new Date(`${current.start}T00:00:00Z`), to: new Date(`${current.end}T00:00:00Z`) } : undefined,
  );

  const summaryPreset = current?.preset && current.preset !== "custom" ? DATE_RANGE_PRESET_LABEL[current.preset] : null;
  const summaryRange = current ? formatDateRange(current.start, current.end) : "Any time";

  function pick(preset: Exclude<DateRangePreset, "custom">) {
    setParam(param, { ...resolveDatePreset(preset), preset });
    setOpen(false);
  }

  function applyCustom() {
    if (!draft?.from) return;
    const start = isoDate(toUtcDay(draft.from));
    const end = isoDate(toUtcDay(draft.to ?? draft.from));
    setParam(param, start <= end ? { start, end, preset: "custom" } : { start: end, end: start, preset: "custom" });
    setCustomOpen(false);
    setOpen(false);
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="type-label-01 text-cds-text-secondary">{label}</span>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setCustomOpen(false);
        }}
        modal
      >
        <PopoverTrigger asChild>
          <Button variant="outline" className="h-10 min-w-56 justify-between" aria-label={`${label}: ${summaryPreset ?? ""} ${summaryRange}`}>
            <span className="flex items-center gap-2 truncate">
              <CalendarDays className="size-4 shrink-0 opacity-70" aria-hidden />
              {summaryPreset ? <span className="font-semibold">{summaryPreset}</span> : null}
              <span className={cn("tabular-nums", summaryPreset && "text-cds-text-secondary")}>{summaryRange}</span>
            </span>
            <ChevronDown className="ml-2 size-4 shrink-0 opacity-70" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          {customOpen ? (
            <div className="flex flex-col">
              <Calendar
                mode="range"
                numberOfMonths={2}
                selected={draft}
                onSelect={setDraft}
                defaultMonth={draft?.from}
                timeZone="UTC"
              />
              <div className="flex items-center justify-between gap-2 border-t border-cds-border-subtle-01 p-2">
                <span className="type-label-01 text-cds-text-secondary tabular-nums">
                  {draft?.from ? formatDateRange(isoDate(toUtcDay(draft.from)), isoDate(toUtcDay(draft.to ?? draft.from))) : "Pick a start and end date"}
                </span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={() => setCustomOpen(false)}>
                    Back
                  </Button>
                  <Button size="sm" onClick={applyCustom} disabled={!draft?.from}>
                    Apply
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <ul className="w-64 py-1" role="listbox" aria-label={label}>
              {presets
                .filter((p): p is Exclude<DateRangePreset, "custom"> => p !== "custom")
                .map((p) => {
                  const active = current?.preset === p;
                  const r = resolveDatePreset(p);
                  return (
                    <li key={p} role="option" aria-selected={active}>
                      <button
                        type="button"
                        onClick={() => pick(p)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-cds-layer-hover-01 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cds-focus"
                      >
                        <Check className={cn("size-4 shrink-0", active ? "opacity-100" : "opacity-0")} strokeWidth={3} aria-hidden />
                        <span className={cn("type-body-compact-01 text-cds-text-primary", active && "font-semibold")}>{DATE_RANGE_PRESET_LABEL[p]}</span>
                        <span className="ml-auto type-label-01 text-cds-text-helper tabular-nums">{formatDateRange(r.start, r.end).replace(/, \d{4}$/, "")}</span>
                      </button>
                    </li>
                  );
                })}
              {presets.includes("custom") ? (
                <li className="mt-1 border-t border-cds-border-subtle-01 pt-1">
                  <button
                    type="button"
                    onClick={() => setCustomOpen(true)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-cds-layer-hover-01 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cds-focus"
                  >
                    <Check className={cn("size-4 shrink-0", current?.preset === "custom" ? "opacity-100" : "opacity-0")} strokeWidth={3} aria-hidden />
                    <span className={cn("type-body-compact-01 text-cds-text-primary", current?.preset === "custom" && "font-semibold")}>
                      {DATE_RANGE_PRESET_LABEL.custom}…
                    </span>
                  </button>
                </li>
              ) : null}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** The calendar works in UTC (timeZone="UTC"); normalise to a UTC calendar day. */
function toUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
