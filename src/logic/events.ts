/**
 * Pure helpers for `table.events@1` (event / log list): severity levels read
 * from whatever a source writes (ERROR, warn, Sev 2, syslog 3…), and
 * timestamps formatted for scanning a log.
 */

export type SeverityLevel = "critical" | "error" | "warning" | "info" | "debug";

/** Most severe first: the order of the filter chips and of a severity sort. */
export const SEVERITY_LEVELS: SeverityLevel[] = ["critical", "error", "warning", "info", "debug"];

const WORDS: Record<string, SeverityLevel> = {
  critical: "critical", crit: "critical", fatal: "critical", emergency: "critical", emerg: "critical", alert: "critical", panic: "critical", blocker: "critical", p1: "critical", sev1: "critical",
  error: "error", err: "error", failure: "error", failed: "error", high: "error", major: "error", severe: "error", p2: "error", sev2: "error",
  warning: "warning", warn: "warning", medium: "warning", moderate: "warning", minor: "warning", p3: "warning", sev3: "warning",
  info: "info", information: "info", informational: "info", notice: "info", low: "info", ok: "info", success: "info", p4: "info", sev4: "info",
  debug: "debug", trace: "debug", verbose: "debug", fine: "debug",
};

/** Syslog numeric levels (RFC 5424): 0–2 critical, 3 error, 4 warning, 5–6 info, 7 debug. */
const SYSLOG: SeverityLevel[] = ["critical", "critical", "critical", "error", "warning", "info", "info", "debug"];

/**
 * A source's severity value → one of five levels. `map` (from `options.severityMap`)
 * wins, matched case-insensitively; unknown values read as info.
 */
export function normalizeSeverity(value: unknown, map?: Record<string, string>): SeverityLevel {
  if (value === null || value === undefined || value === "") return "info";
  const raw = String(value).trim();
  const key = raw.toLowerCase();
  if (map) {
    const hit = Object.entries(map).find(([k]) => k.toLowerCase() === key)?.[1];
    if (hit && (SEVERITY_LEVELS as string[]).includes(hit)) return hit as SeverityLevel;
  }
  if (/^\d+$/.test(key)) return SYSLOG[Math.min(7, Number(key))];
  const compact = key.replace(/[\s_-]+/g, "");
  return WORDS[compact] ?? WORDS[key.split(/[\s:_-]/)[0]] ?? "info";
}

/** Epoch ms for an ISO string, epoch seconds / ms, or Date; null when unreadable. */
export function toEpoch(value: unknown): number | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value === "number" && Number.isFinite(value)) return value < 1e11 ? value * 1000 : value;
  if (typeof value === "string" && value.trim() !== "") {
    if (/^\d+(\.\d+)?$/.test(value.trim())) return toEpoch(Number(value));
    // "2026-12-03 14:22:05" (space, no zone) is read as UTC like the ISO form, not as local time.
    const s = /^\d{4}-\d{2}-\d{2} \d/.test(value) ? value.replace(" ", "T") : value;
    const t = Date.parse(/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s) ? `${s}Z` : s);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/** "Dec 3, 14:22:05" in UTC (the year only when it differs from `now`'s). */
export function formatEventTime(value: unknown, now: number = Date.now(), timeZone = "UTC"): string {
  const t = toEpoch(value);
  if (t === null) return value == null || value === "" ? "—" : String(value);
  const d = new Date(t);
  const sameYear = d.getUTCFullYear() === new Date(now).getUTCFullYear();
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), timeZone });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone });
  return `${date}, ${time}`;
}
