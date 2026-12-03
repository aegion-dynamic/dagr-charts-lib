/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Bug, ChevronRight, CircleX, Info, OctagonX, Search, TriangleAlert, type LucideIcon } from "lucide-react";

import { Button } from "../../ui/button";
import { Input } from "../../ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table";
import { normalizeSeverity, formatEventTime, SEVERITY_LEVELS, toEpoch, type SeverityLevel } from "../../logic/events";
import { formatValue } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";
import { cn } from "../../ui/cn";

import { optionBool, optionNumber, optionString, WidgetBodyState } from "./shared";

const LEVEL: Record<SeverityLevel, { label: string; color: string; Icon: LucideIcon }> = {
  critical: { label: "Critical", color: "var(--viz-status-critical)", Icon: OctagonX },
  error: { label: "Error", color: "var(--viz-status-serious)", Icon: CircleX },
  warning: { label: "Warning", color: "var(--viz-status-warning)", Icon: TriangleAlert },
  info: { label: "Info", color: "var(--viz-1)", Icon: Info },
  debug: { label: "Debug", color: "var(--viz-total)", Icon: Bug },
};

interface EventRow {
  row: Row;
  index: number;
  level: SeverityLevel;
  raw: string;
  t: number | null;
  message: string;
  source?: string;
}

/**
 * `table.events@1` — an event / log list: one row per event with its
 * severity, timestamp and log line. `encoding.severity`, `encoding.time` and
 * `encoding.message` name the columns; `encoding.source` adds a column (host,
 * service, asset). Severities are read loosely (FATAL, err, Sev 2, syslog 0–7,
 * High / Medium / Low…) into five levels — critical, error, warning, info,
 * debug — each drawn with its icon and word; `options.severityMap: { raw:
 * level }` overrides the reading.
 *
 * The header has a chip per level with its count (click to show only the
 * chosen levels) and a search over the log line and source. Newest first by
 * default (`options.order: asc | desc | query`); `options.pageSize` (default
 * 50) rows, then "Show more". Long lines are cut to one line; the chevron
 * expands one. `options.search: false` hides the search box.
 *
 * Select: clicking a row emits `select` with `{ "column.<name>": value }` for
 * every column, like `table@1`.
 */
export function EventListWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const sevCol = enc.severity;
  const timeCol = enc.time ?? enc.x;
  const msgCol = enc.message ?? enc.label;
  const srcCol = enc.source;
  const order = optionString(options, "order") ?? "desc";
  const pageSize = optionNumber(options, "pageSize") ?? 50;
  const searchable = options?.search === undefined ? true : optionBool(options, "search");
  const severityMap = options?.severityMap && typeof options.severityMap === "object" ? (options.severityMap as Record<string, string>) : undefined;
  const mapKey = JSON.stringify(severityMap ?? null);
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");

  const [levels, setLevels] = useState<Set<SeverityLevel>>(new Set());
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(pageSize);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const events = useMemo<EventRow[]>(() => {
    if (!msgCol) return [];
    const out = data.rows.map((r, index) => ({
      row: r,
      index,
      level: normalizeSeverity(sevCol ? r[sevCol] : undefined, severityMap),
      raw: sevCol && r[sevCol] != null ? String(r[sevCol]) : "",
      t: timeCol ? toEpoch(r[timeCol]) : null,
      message: r[msgCol] == null ? "" : String(r[msgCol]),
      source: srcCol && r[srcCol] != null ? String(r[srcCol]) : undefined,
    }));
    if (order === "query" || !timeCol) return out;
    const dir = order === "asc" ? 1 : -1;
    // Unreadable times sink to the end either way; ties keep the query's order.
    return out.sort((a, b) => (a.t === null ? 1 : b.t === null ? -1 : (a.t - b.t) * dir) || a.index - b.index);
  }, [data.rows, sevCol, timeCol, msgCol, srcCol, order, mapKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const c = Object.fromEntries(SEVERITY_LEVELS.map((l) => [l, 0])) as Record<SeverityLevel, number>;
    events.forEach((e) => (c[e.level] += 1));
    return c;
  }, [events]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      events.filter(
        (e) => (levels.size === 0 || levels.has(e.level)) && (!q || e.message.toLowerCase().includes(q) || (e.source ?? "").toLowerCase().includes(q)),
      ),
    [events, levels, q],
  );
  useEffect(() => setShown(pageSize), [pageSize, levels, q]);

  if (!msgCol) {
    return <p className="type-body-compact-01 text-cds-text-error">This list needs encoding.message (the log line column).</p>;
  }

  const selectedEntries = Object.entries(selection).filter(([k]) => k.startsWith("column."));
  const isSelected = (r: Row) => selectedEntries.length > 0 && selectedEntries.every(([k, v]) => String(r[k.slice("column.".length)]) === String(v));
  const select = (r: Row) => emit("select", Object.fromEntries(Object.entries(r).map(([k, v]) => [`column.${k}`, v])));
  const toggleLevel = (l: SeverityLevel) =>
    setLevels((cur) => {
      const next = new Set(cur);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });
  const toggleExpanded = (i: number) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  const now = Date.now();
  const page = visible.slice(0, shown);

  return (
    <WidgetBodyState data={data} isEmpty={events.length === 0} minHeight={minHeight} emptyText="No events for the current filters.">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by severity">
            {SEVERITY_LEVELS.filter((l) => counts[l] > 0 || l === "critical" || l === "error" || l === "warning").map((l) => {
              const { label, color, Icon } = LEVEL[l];
              const on = levels.has(l);
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => toggleLevel(l)}
                  aria-pressed={on}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 border px-2 type-label-01 outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cds-focus",
                    on ? "border-cds-border-interactive bg-cds-layer-selected-01 text-cds-text-primary" : "border-cds-border-subtle-01 text-cds-text-secondary hover:bg-cds-layer-hover-01",
                    counts[l] === 0 && "opacity-60",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" style={{ color }} aria-hidden />
                  <span>{label}</span>
                  <span className="tabular-nums text-cds-text-primary">{formatValue(counts[l], "integer")}</span>
                </button>
              );
            })}
          </div>
          {searchable ? (
            <div className="relative min-w-40 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-cds-icon-secondary" aria-hidden />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search log lines" aria-label="Search log lines" className="h-7 pl-8" />
            </div>
          ) : null}
          <span className="ml-auto type-helper-text-01 tabular-nums text-cds-text-helper" aria-live="polite">
            {visible.length === events.length ? `${formatValue(events.length, "integer")} events` : `${formatValue(visible.length, "integer")} of ${formatValue(events.length, "integer")}`}
          </span>
        </div>

        <div className="overflow-x-auto">
          <Table className="table-fixed">
            {spec.title ? <caption className="sr-only">{spec.title}</caption> : null}
            <colgroup>
              <col className="w-8" />
              <col className="w-28" />
              <col className="w-40" />
              {srcCol ? <col className="w-32" /> : null}
              <col />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead aria-label="Expand" />
                <TableHead className="type-label-01">Severity</TableHead>
                <TableHead className="type-label-01">Time (UTC)</TableHead>
                {srcCol ? <TableHead className="type-label-01">{srcCol}</TableHead> : null}
                <TableHead className="type-label-01">{msgCol}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={srcCol ? 5 : 4} className="py-6 text-center type-body-compact-01 text-cds-text-secondary">
                    No events match.
                  </TableCell>
                </TableRow>
              ) : (
                page.map((e) => {
                  const { label, color, Icon } = LEVEL[e.level];
                  const open = expanded.has(e.index);
                  const sel = isSelected(e.row);
                  return (
                    <TableRow
                      key={e.index}
                      data-state={sel ? "selected" : undefined}
                      className={cn("align-top", sel && "bg-cds-layer-selected-01", "cursor-pointer")}
                      onClick={() => (selectable ? select(e.row) : toggleExpanded(e.index))}
                      aria-selected={selectable ? sel : undefined}
                    >
                      <TableCell className="py-1.5 pl-1 pr-0" style={{ boxShadow: `inset 3px 0 0 ${color}` }}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 w-6 p-0"
                          aria-expanded={open}
                          aria-label={open ? "Collapse log line" : "Expand log line"}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            toggleExpanded(e.index);
                          }}
                        >
                          <ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} aria-hidden />
                        </Button>
                      </TableCell>
                      <TableCell className="py-1.5">
                        <span className="inline-flex items-center gap-1.5 type-body-compact-01" title={e.raw && e.raw.toLowerCase() !== e.level ? `${label} (source: ${e.raw})` : label}>
                          <Icon className="size-4 shrink-0" style={{ color }} aria-hidden />
                          {label}
                        </span>
                      </TableCell>
                      <TableCell className="py-1.5 type-code-01 whitespace-nowrap tabular-nums text-cds-text-secondary" title={timeCol ? String(e.row[timeCol] ?? "") : undefined}>
                        {timeCol ? formatEventTime(e.row[timeCol], now) : "—"}
                      </TableCell>
                      {srcCol ? (
                        <TableCell className="truncate py-1.5 type-body-compact-01 text-cds-text-secondary" title={e.source}>
                          {e.source ?? "—"}
                        </TableCell>
                      ) : null}
                      <TableCell className={cn("py-1.5 type-code-01 text-cds-text-primary", open ? "whitespace-pre-wrap break-words" : "truncate")} title={open ? undefined : e.message}>
                        {e.message || "—"}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {visible.length > shown ? (
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + pageSize)}>
              Show {formatValue(Math.min(pageSize, visible.length - shown), "integer")} more
            </Button>
            <span className="type-helper-text-01 text-cds-text-helper">
              Showing {formatValue(shown, "integer")} of {formatValue(visible.length, "integer")}
            </span>
          </div>
        ) : null}
      </div>
    </WidgetBodyState>
  );
}
