/**
 * Value formatting shared by the dashboard widgets (M4). Pure, no React, no
 * `@/` imports (unit-tested by vitest without path aliases).
 *
 * Conventions follow the dataviz skill: compact values auto-scale
 * (1,284 / 12.9K / $4.2M), axis ticks are round and one style per axis,
 * percents are fractions (0.0068 → 0.68%) as the data sources store them.
 */

export type ValueFormat = "currency" | "percent" | "integer" | "decimal" | "number" | "date" | "datetime";

export interface FormatOptions {
  compact?: boolean;
  currency?: string;
  /** Fraction digits for decimal / percent (defaults: percent 2, decimal 2). */
  digits?: number;
  /** Always show a sign (+/−) for non-zero numbers. */
  signed?: boolean;
}

const MINUS = "−";

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value))) return Number(value);
  return null;
}

function withSign(text: string, n: number, signed: boolean | undefined): string {
  if (n < 0) return text.replace("-", MINUS);
  if (signed && n > 0) return `+${text}`;
  return text;
}

/** ISO date / datetime → "Nov 7, 2026" / "Nov 7, 2026, 06:30". Leaves other strings untouched. */
export function formatDate(value: unknown, withTime = false): string {
  if (value === null || value === undefined || value === "") return "—";
  const s = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(s) ? "UTC" : undefined,
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  });
}

/**
 * Format one value for display. Unknown / non-numeric values for numeric
 * formats fall back to `String(value)`; null and undefined render as an em dash.
 */
export function formatValue(value: unknown, format?: ValueFormat | string, opts: FormatOptions = {}): string {
  if (value === null || value === undefined || value === "") return "—";
  if (format === "date") return formatDate(value);
  if (format === "datetime") return formatDate(value, true);
  const n = toNumber(value);
  if (n === null) return String(value);
  const compact = opts.compact ? { notation: "compact" as const, maximumFractionDigits: 1 } : {};
  switch (format) {
    case "currency": {
      const text = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: opts.currency ?? "USD",
        // Currency style defaults to 2 minimum fraction digits; compact values drop trailing zeros.
        minimumFractionDigits: opts.compact || Math.abs(n) >= 100 ? 0 : 2,
        maximumFractionDigits: opts.compact ? 1 : Math.abs(n) >= 100 ? 0 : 2,
        ...compact,
      }).format(n);
      return withSign(text, n, opts.signed);
    }
    case "percent": {
      const text = new Intl.NumberFormat("en-US", {
        style: "percent",
        minimumFractionDigits: opts.digits ?? 2,
        maximumFractionDigits: opts.digits ?? 2,
      }).format(n);
      return withSign(text, n, opts.signed);
    }
    case "integer":
      return withSign(new Intl.NumberFormat("en-US", { maximumFractionDigits: 0, ...compact }).format(n), n, opts.signed);
    case "decimal":
      return withSign(
        new Intl.NumberFormat("en-US", {
          // Compact caps the fraction digits at 1, so the minimum must not exceed it (RangeError).
          minimumFractionDigits: opts.compact ? 0 : (opts.digits ?? 2),
          maximumFractionDigits: opts.digits ?? 2,
          ...compact,
        }).format(n),
        n,
        opts.signed,
      );
    default:
      return withSign(
        new Intl.NumberFormat("en-US", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2, ...compact }).format(n),
        n,
        opts.signed,
      );
  }
}

/**
 * Axis tick formatter for a value axis: compact once the axis reaches 10,000
 * (0 / 10K / 20K), in full below; one style per axis (pass the axis max).
 */
export function axisTickFormatter(format?: ValueFormat | string, axisMax = 0, currency?: string): (value: unknown) => string {
  const compact = Math.abs(axisMax) >= 10_000;
  return (value) => {
    if (format === "percent") return formatValue(value, "percent", { digits: Math.abs(axisMax) < 0.1 ? 1 : 0 });
    if (format === "currency") return formatValue(value, "currency", { compact, currency });
    return formatValue(value, format === "date" || format === "datetime" ? format : "number", { compact });
  };
}

/** Category / time axis ticks: ISO dates become "Nov 7"; anything else is printed as is. */
export function categoryTickFormatter(value: unknown): string {
  const s = String(value ?? "");
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: s.length === 10 ? "UTC" : undefined });
    }
  }
  return s;
}

export type DeltaShow = "percent" | "absolute" | "both";

export interface Delta {
  /** Signed absolute change (current − previous). */
  absolute: number;
  /** Signed relative change, null when the previous value is 0. */
  relative: number | null;
  direction: "up" | "down" | "flat";
  /** Display text, e.g. "+4.2%", "−$12.8K", "+$12.8K (+4.2%)". */
  text: string;
}

/** Change from `previous` to `current`, or null when either is not a number. */
export function formatDelta(
  current: unknown,
  previous: unknown,
  show: DeltaShow = "percent",
  format?: ValueFormat | string,
  currency?: string,
): Delta | null {
  const c = toNumber(current);
  const p = toNumber(previous);
  if (c === null || p === null) return null;
  const absolute = c - p;
  const relative = p === 0 ? null : absolute / Math.abs(p);
  const direction = absolute > 0 ? "up" : absolute < 0 ? "down" : "flat";
  const pct = relative === null ? "—" : formatValue(relative, "percent", { digits: 1, signed: true });
  const abs = formatValue(absolute, format === "percent" ? "percent" : format, { compact: true, signed: true, currency });
  const text = show === "absolute" ? abs : show === "both" ? `${abs} (${pct})` : pct;
  return { absolute, relative, direction, text };
}

// ---------------------------------------------------------------------------
// Date-range presets (filter.dateRange@1)
// ---------------------------------------------------------------------------

export type DateRangePreset = "last7d" | "last30d" | "last90d" | "mtd" | "qtd" | "ytd" | "custom";

export const DATE_RANGE_PRESET_LABEL: Record<DateRangePreset, string> = {
  last7d: "Last 7 days",
  last30d: "Last 30 days",
  last90d: "Last 90 days",
  mtd: "Month to date",
  qtd: "Quarter to date",
  ytd: "Year to date",
  custom: "Custom range",
};

/** YYYY-MM-DD of a date in UTC. */
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The viewer's local calendar day, as a UTC-midnight Date (what the preset maths works in). */
export function localToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/**
 * Concrete inclusive range for a preset, relative to `today` (a UTC-midnight
 * calendar day; defaults to the viewer's local today, so a reader east of UTC
 * just after midnight gets their own date, not UTC's). `last7d` ends today and
 * spans 7 days including today.
 */
export function resolveDatePreset(preset: Exclude<DateRangePreset, "custom">, today: Date = localToday()): { start: string; end: string } {
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const start = new Date(end);
  switch (preset) {
    case "last7d":
      start.setUTCDate(end.getUTCDate() - 6);
      break;
    case "last30d":
      start.setUTCDate(end.getUTCDate() - 29);
      break;
    case "last90d":
      start.setUTCDate(end.getUTCDate() - 89);
      break;
    case "mtd":
      start.setUTCDate(1);
      break;
    case "qtd":
      start.setUTCMonth(Math.floor(end.getUTCMonth() / 3) * 3, 1);
      break;
    case "ytd":
      start.setUTCMonth(0, 1);
      break;
  }
  return { start: isoDate(start), end: isoDate(end) };
}

/** "Oct 10 – Nov 8, 2026" (year shown once when both ends share it). */
export function formatDateRange(start: string, end: string): string {
  if (!start || !end) return "—";
  const s = new Date(`${start}T00:00:00Z`);
  const e = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return `${start} – ${end}`;
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  const left = s.toLocaleDateString("en-US", { month: "short", day: "numeric", year: sameYear ? undefined : "numeric", timeZone: "UTC" });
  const right = e.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `${left} – ${right}`;
}

/** CSV text for rows (RFC 4180 quoting). */
export function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const cell = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map(cell).join(","), ...rows.map((r) => columns.map((c) => cell(r[c])).join(","))].join("\n");
}
