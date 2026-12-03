/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";

import { Button } from "../../ui/button";
import { toCsv, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";

import { columnCurrency, columnFormat, optionBool, optionNumber, RowsTable, WidgetBodyState, type CellSpec } from "./shared";

/**
 * `table@1` — the rows of `data`, columns from `options.columns` (or every
 * result column), formats from the data source's column formats, client-side
 * pagination (`options.pageSize`, default 25) and an optional CSV download of
 * all loaded rows (`options.export`). Clicking a row emits `select` with
 * `{ "column.<name>": value }` for every column, so interactions can write
 * any column into a param (`set.from: column.ticker`).
 *
 * `options.columns` entries are column names or objects
 * `{ name, label?, format?, rag?: { good, bad, upIsGood? }, status?: true | { map }, bar?: true }`
 * (see `CellSpec`): threshold-coloured numbers, status pills and in-cell bars.
 */
export function TableWidget({ spec, data, emit, selection }: WidgetProps) {
  const options = spec.options;
  const pageSize = optionNumber(options, "pageSize") ?? 25;
  const exportable = optionBool(options, "export");
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const [page, setPage] = useState(0);

  const cells = useMemo(() => {
    const out: Record<string, CellSpec> = {};
    if (Array.isArray(options?.columns)) {
      (options.columns as unknown[]).forEach((c) => {
        if (c && typeof c === "object" && typeof (c as { name?: unknown }).name === "string") {
          const { name, ...spec } = c as CellSpec & { name: string };
          out[name] = spec;
        }
      });
    }
    return out;
  }, [options?.columns]);

  const columns = useMemo(() => {
    const declared = Array.isArray(options?.columns)
      ? (options.columns as unknown[]).map((c) => (c && typeof c === "object" ? String((c as { name?: unknown }).name ?? "") : String(c))).filter(Boolean)
      : null;
    if (declared?.length) return declared;
    if (data.columns.length) return data.columns.map((c) => c.name);
    const keys: string[] = [];
    data.rows.forEach((r) => Object.keys(r).forEach((k) => keys.includes(k) || keys.push(k)));
    return keys;
  }, [options?.columns, data.columns, data.rows]);

  const formats = useMemo(
    () => Object.fromEntries(columns.map((c) => [c, columnFormat(data.columns, c)])) as Partial<Record<string, ValueFormat>>,
    [columns, data.columns],
  );

  const currency = useMemo(() => columnCurrency(data.columns, columns, options), [data.columns, columns, options]);

  const pages = Math.max(1, Math.ceil(data.rows.length / pageSize));
  useEffect(() => {
    if (page > pages - 1) setPage(0);
  }, [page, pages]);
  const pageRows = data.rows.slice(page * pageSize, page * pageSize + pageSize);

  const selectedEntries = Object.entries(selection).filter(([k]) => k.startsWith("column."));
  const isSelected = selectedEntries.length
    ? (r: Row) => selectedEntries.every(([k, v]) => String(r[k.slice("column.".length)]) === String(v))
    : undefined;

  function download() {
    const blob = new Blob([toCsv(columns, data.rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(spec.title ?? "table").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <WidgetBodyState data={data}>
      <div className="flex flex-col gap-2">
        <RowsTable
          columns={columns}
          cells={cells}
          rows={pageRows}
          formats={formats}
          currency={currency}
          isSelected={isSelected}
          onRowClick={selectable ? (r) => emit("select", Object.fromEntries(columns.map((c) => [`column.${c}`, r[c]]))) : undefined}
          caption={spec.title}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="type-label-01 text-cds-text-secondary tabular-nums">
            {data.rows.length === 0 ? "0 rows" : `${page * pageSize + 1}–${Math.min((page + 1) * pageSize, data.rows.length)} of ${data.rows.length}`}
            {data.truncated ? " (limit reached)" : ""}
          </p>
          <div className="flex items-center gap-1">
            {exportable ? (
              <Button variant="ghost" size="sm" onClick={download}>
                <Download className="mr-1 size-4" aria-hidden /> CSV
              </Button>
            ) : null}
            {pages > 1 ? (
              <>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} aria-label="Previous page">
                  <ChevronLeft className="size-4" aria-hidden />
                </Button>
                <span className="type-label-01 text-cds-text-secondary tabular-nums">
                  {page + 1} / {pages}
                </span>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1} aria-label="Next page">
                  <ChevronRight className="size-4" aria-hidden />
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </WidgetBodyState>
  );
}
