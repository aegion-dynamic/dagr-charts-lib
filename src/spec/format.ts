/**
 * The format DSL (library.md §4.2): one declarative formatter used by axis ticks,
 * tooltips, data labels and table cells.
 *
 * Conventions:
 * - Locale defaults to "en-US" (not the runtime default) so server and client
 *   renders match and Next.js hydration stays stable.
 * - Dates are parsed and printed in UTC. "2025-01" and "2025-01-31" are treated as
 *   calendar dates, never shifted by the viewer's timezone.
 * - `basis` says how the input is expressed: for `percent`, "fraction" means
 *   0.32 → 32%, "points" (default) means 0.32 → 0.32%. For `bps`, "fraction"
 *   means 0.0032 → 32 bps and "points" means percent points, 0.32 → 32 bps.
 * - Non-numeric strings given to a numeric format pass through unchanged, so a
 *   category label never turns into "NaN".
 */
import type { Format } from "./types";

export const DEFAULT_LOCALE = "en-US";
export const DEFAULT_NULL_TEXT = "—";
export const DEFAULT_DATE_FORMAT = "yyyy-MM-dd";

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateParts = new Map<string, Intl.DateTimeFormat>();

function numberFormat(locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(opts)}`;
  let nf = numberFormats.get(key);
  if (!nf) {
    nf = new Intl.NumberFormat(locale, opts);
    numberFormats.set(key, nf);
  }
  return nf;
}

function datePart(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(opts)}`;
  let df = dateParts.get(key);
  if (!df) {
    df = new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" });
    dateParts.set(key, df);
  }
  return df;
}

function defaultDecimals(type: NonNullable<Format["type"]>): number {
  return type === "integer" || type === "bps" ? 0 : 2;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

/** Parse a spec date value (ISO string, "yyyy-MM", epoch ms, Date) as UTC. */
export function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") return Number.isFinite(value) ? new Date(value) : null;
  if (typeof value === "string") {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
    if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : 1));
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : new Date(t);
  }
  return null;
}

/** Supported tokens (date-fns names): yyyy yy MMMM MMM MM M dd d EEEE EEE HH H mm ss, 'literal'. */
const DATE_TOKEN = /'([^']*)'|yyyy|yy|MMMM|MMM|MM|M|dd|d|EEEE|EEE|HH|H|mm|ss/g;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function formatDate(date: Date, pattern: string = DEFAULT_DATE_FORMAT, locale: string = DEFAULT_LOCALE): string {
  return pattern.replace(DATE_TOKEN, (token: string, literal: string | undefined) => {
    if (literal !== undefined) return literal;
    switch (token) {
      case "yyyy":
        return pad(date.getUTCFullYear(), 4);
      case "yy":
        return pad(date.getUTCFullYear() % 100);
      case "MMMM":
        return datePart(locale, { month: "long" }).format(date);
      case "MMM":
        return datePart(locale, { month: "short" }).format(date);
      case "MM":
        return pad(date.getUTCMonth() + 1);
      case "M":
        return String(date.getUTCMonth() + 1);
      case "dd":
        return pad(date.getUTCDate());
      case "d":
        return String(date.getUTCDate());
      case "EEEE":
        return datePart(locale, { weekday: "long" }).format(date);
      case "EEE":
        return datePart(locale, { weekday: "short" }).format(date);
      case "HH":
        return pad(date.getUTCHours());
      case "H":
        return String(date.getUTCHours());
      case "mm":
        return pad(date.getUTCMinutes());
      case "ss":
        return pad(date.getUTCSeconds());
      default:
        return token;
    }
  });
}

/** Format one value. `fmt` defaults to `{ type: "number" }`. */
export function formatValue(value: unknown, fmt: Format = {}): string {
  const nullText = fmt.nullText ?? DEFAULT_NULL_TEXT;
  if (value === null || value === undefined || value === "") return nullText;

  const type = fmt.type ?? "number";
  const prefix = fmt.prefix ?? "";
  const suffix = fmt.suffix ?? "";
  const locale = fmt.locale ?? DEFAULT_LOCALE;

  if (type === "string") return `${prefix}${String(value)}${suffix}`;

  if (type === "date") {
    const d = toDate(value);
    return d ? `${prefix}${formatDate(d, fmt.dateFormat, locale)}${suffix}` : String(value);
  }

  if (typeof value === "boolean") return String(value);
  let n = toNumber(value);
  if (n === null) return typeof value === "number" ? nullText : String(value);
  if (!Number.isFinite(n)) return nullText;

  n *= fmt.scale ?? 1;
  let unit = "";
  if (type === "percent") {
    if (fmt.basis === "fraction") n *= 100;
    unit = "%";
  } else if (type === "bps") {
    n *= fmt.basis === "fraction" ? 10_000 : 100;
    unit = " bps";
  }

  const decimals = type === "integer" ? 0 : (fmt.decimals ?? defaultDecimals(type));
  const opts: Intl.NumberFormatOptions = {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: fmt.grouping ?? true,
    // "negative" hides the sign on values that round to zero (no "-0.00").
    signDisplay: fmt.signed ? "exceptZero" : ("negative" as Intl.NumberFormatOptions["signDisplay"]),
  };
  if (type === "currency") {
    opts.style = "currency";
    opts.currency = fmt.currency ?? "USD";
  }

  return `${prefix}${numberFormat(locale, opts).format(n)}${unit}${suffix}`;
}

/** Curried form for Recharts props: `tickFormatter={format(axis.tick?.format)}`. */
export function format(fmt?: Format): (value: unknown) => string {
  return (value) => formatValue(value, fmt);
}

/** First defined format wins (series → seriesMeta → tooltip fallback). */
export function pickFormat(...candidates: Array<Format | undefined>): Format | undefined {
  return candidates.find((f) => f !== undefined);
}
