/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

import { Button } from "../../ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../../ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import { Skeleton } from "../../ui/skeleton";
import type { WidgetProps } from "../contract";
import { cn } from "../../ui/cn";

import { optionBool, optionString } from "./shared";

const ALL = "__all__";

/**
 * `filter.select@1` — writes `spec.param`. Options are the distinct values of
 * the query's first dimension (the renderer drops this widget's own param from
 * that query, so the list is never filtered by itself), or `options.values`
 * when static. Multi-select when `options.multi` or when the param already
 * holds an array (`multi: true` params default to null or a list).
 * `options.allLabel` is the "no filter" choice: it writes null.
 */
export function FilterSelectWidget({ spec, data, params, setParam, paramSpec }: WidgetProps) {
  const options = spec.options;
  const param = spec.param ?? "";
  const label = optionString(options, "label") ?? spec.title ?? param;
  const allLabel = optionString(options, "allLabel") ?? "All";
  const searchable = optionBool(options, "searchable");
  const current = params[param];
  const multi = optionBool(options, "multi") || paramSpec?.multi === true || Array.isArray(current);
  const selected: string[] = Array.isArray(current) ? current.map(String) : current == null || current === "" ? [] : [String(current)];
  const [open, setOpen] = useState(false);

  const values = useMemo(() => {
    if (Array.isArray(options?.values)) return (options.values as unknown[]).map(String);
    const dim = spec.data?.dimensions?.[0] ?? data.columns[0]?.name;
    if (!dim) return [];
    const seen = new Set<string>();
    data.rows.forEach((r) => {
      const v = r[dim];
      if (v !== null && v !== undefined && v !== "") seen.add(String(v));
    });
    return [...seen].sort((a, b) => a.localeCompare(b));
  }, [options?.values, spec.data?.dimensions, data.columns, data.rows]);

  function choose(v: string) {
    if (v === ALL) {
      setParam(param, null);
      setOpen(false);
      return;
    }
    if (multi) {
      const next = selected.includes(v) ? selected.filter((s) => s !== v) : [...selected, v];
      setParam(param, next.length ? next : null);
    } else {
      setParam(param, selected[0] === v ? null : v);
      setOpen(false);
    }
  }

  const summary = selected.length === 0 ? allLabel : selected.length <= 2 ? selected.join(", ") : `${selected.length} selected`;

  if (data.status === "loading" && values.length === 0) {
    return <Skeleton className="h-10 w-56" aria-label={`Loading ${label}`} />;
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="type-label-01 text-cds-text-secondary">{label}</span>
      <div className="flex items-center gap-1">
        <Popover open={open} onOpenChange={setOpen} modal>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-label={`${label}: ${summary}`}
              className={cn("h-10 min-w-48 justify-between", selected.length === 0 && "text-cds-text-secondary")}
            >
              <span className="truncate">{summary}</span>
              <ChevronDown className="ml-2 size-4 shrink-0 opacity-70" aria-hidden />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-0" align="start">
            <Command>
              {searchable ? <CommandInput placeholder={`Search ${label.toLowerCase()}…`} /> : null}
              <CommandList>
                <CommandEmpty>{data.status === "error" ? (data.error ?? "Could not load the options.") : "No matches."}</CommandEmpty>
                <CommandGroup>
                  <CommandItem value={ALL} onSelect={() => choose(ALL)}>
                    <Check className={cn("mr-2 size-4", selected.length === 0 ? "opacity-100" : "opacity-0")} aria-hidden />
                    {allLabel}
                  </CommandItem>
                  {values.map((v) => (
                    <CommandItem key={v} value={v} onSelect={() => choose(v)}>
                      <Check className={cn("mr-2 size-4", selected.includes(v) ? "opacity-100" : "opacity-0")} aria-hidden />
                      {v}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {selected.length > 0 ? (
          <Button variant="ghost" size="sm" className="h-10 w-10 p-0" onClick={() => setParam(param, null)} aria-label={`Clear ${label}`}>
            <X className="size-4" aria-hidden />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
