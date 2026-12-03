/**
 * Pure data shaping for the dashboard chart widgets (waterfall, funnel,
 * heatmap, treemap, stacked bars, KPI sparkline / bullet, table status cells).
 * No React and no `@/` imports, so vitest runs it without path aliases.
 */

type Row = Record<string, unknown>;

export function toNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) return Number(v);
  return null;
}

// ---------------------------------------------------------------------------
// Waterfall
// ---------------------------------------------------------------------------

export interface WaterfallStep {
  category: string;
  /** The row's value: a change for a step, the level for a total. */
  value: number;
  /** Running level before and after this bar. */
  start: number;
  end: number;
  /** Bar extent [low, high] for a range bar. */
  range: [number, number];
  kind: "increase" | "decrease" | "total";
}

/**
 * Rows in query order → waterfall bars. A row whose category is in `totals`
 * is drawn as a full bar from zero: at its own value when it has one,
 * otherwise at the running level; the running level continues from it. A
 * first row that is not a total starts from zero.
 */
export function waterfallSteps(rows: Row[], category: string, value: string, totals: string[] = []): WaterfallStep[] {
  const totalSet = new Set(totals);
  let level = 0;
  const out: WaterfallStep[] = [];
  for (const r of rows) {
    const cat = String(r[category] ?? "");
    const v = toNum(r[value]);
    if (totalSet.has(cat)) {
      const lvl = v ?? level;
      out.push({ category: cat, value: lvl, start: 0, end: lvl, range: [Math.min(0, lvl), Math.max(0, lvl)], kind: "total" });
      level = lvl;
      continue;
    }
    if (v === null) continue;
    const start = level;
    const end = level + v;
    out.push({ category: cat, value: v, start, end, range: [Math.min(start, end), Math.max(start, end)], kind: v >= 0 ? "increase" : "decrease" });
    level = end;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Funnel
// ---------------------------------------------------------------------------

export interface FunnelStep {
  category: string;
  value: number;
  /** Share of the widest stage (bar width), 0..1. */
  width: number;
  /** Conversion from the previous stage; null for the first. */
  fromPrevious: number | null;
  /** Conversion from the first stage. */
  fromFirst: number | null;
}

/** Stages in query order (sum duplicates of a stage, keep first-seen order). */
export function funnelSteps(rows: Row[], category: string, value: string): FunnelStep[] {
  const order: string[] = [];
  const sums = new Map<string, number>();
  for (const r of rows) {
    const cat = String(r[category] ?? "");
    const v = toNum(r[value]);
    if (v === null) continue;
    if (!sums.has(cat)) order.push(cat);
    sums.set(cat, (sums.get(cat) ?? 0) + v);
  }
  const values = order.map((c) => sums.get(c) ?? 0);
  const max = Math.max(0, ...values);
  const first = values[0];
  return order.map((c, i) => ({
    category: c,
    value: values[i],
    width: max > 0 ? Math.max(0, values[i]) / max : 0,
    fromPrevious: i === 0 || !values[i - 1] ? null : values[i] / values[i - 1],
    fromFirst: !first ? null : values[i] / first,
  }));
}

// ---------------------------------------------------------------------------
// Heatmap
// ---------------------------------------------------------------------------

export const SEQ_STEPS = 7;
export const DIV_STEPS = 4;

export type HeatBucket = { kind: "seq"; step: number } | { kind: "neg" | "pos"; step: number } | { kind: "mid" } | { kind: "none" };

/**
 * Colour bucket for one heatmap cell. Sequential: steps 1..SEQ_STEPS from the
 * domain min to max (one hue). Diverging: `mid` within 2% of the arm's range
 * of the midpoint, else steps 1..DIV_STEPS along the negative or positive arm,
 * each arm scaled to its own extreme so equal distances read equally.
 */
export function heatBucket(
  value: unknown,
  domain: { min: number; max: number },
  scale: "sequential" | "diverging" = "sequential",
  midpoint = 0,
): HeatBucket {
  const v = toNum(value);
  if (v === null) return { kind: "none" };
  if (scale === "diverging") {
    const arm = v >= midpoint ? domain.max - midpoint : midpoint - domain.min;
    if (arm <= 0) return { kind: "mid" };
    const t = Math.abs(v - midpoint) / arm;
    if (t < 0.02) return { kind: "mid" };
    return { kind: v > midpoint ? "pos" : "neg", step: Math.min(DIV_STEPS, Math.max(1, Math.ceil(t * DIV_STEPS))) };
  }
  const span = domain.max - domain.min;
  if (span <= 0) return { kind: "seq", step: Math.ceil(SEQ_STEPS / 2) };
  const t = (v - domain.min) / span;
  return { kind: "seq", step: Math.min(SEQ_STEPS, Math.max(1, Math.floor(t * SEQ_STEPS) + 1)) };
}

export interface HeatGrid {
  xs: string[];
  ys: string[];
  /** `${y}\u0000${x}` → value (summed when the query returns duplicates). */
  cells: Map<string, number>;
  min: number;
  max: number;
}

export const heatKey = (y: string, x: string) => `${y}\u0000${x}`;

/** Long rows → grid. x sorted ascending when `sortX`, y in first-seen (query) order. */
export function heatGrid(rows: Row[], x: string, y: string, value: string, sortX = true): HeatGrid {
  const xs: string[] = [];
  const ys: string[] = [];
  const cells = new Map<string, number>();
  for (const r of rows) {
    const xv = String(r[x] ?? "");
    const yv = String(r[y] ?? "");
    const v = toNum(r[value]);
    if (!xs.includes(xv)) xs.push(xv);
    if (!ys.includes(yv)) ys.push(yv);
    if (v === null) continue;
    const k = heatKey(yv, xv);
    cells.set(k, (cells.get(k) ?? 0) + v);
  }
  if (sortX) xs.sort((a, b) => a.localeCompare(b));
  const vals = [...cells.values()];
  return { xs, ys, cells, min: vals.length ? Math.min(...vals) : 0, max: vals.length ? Math.max(...vals) : 0 };
}

// ---------------------------------------------------------------------------
// Treemap
// ---------------------------------------------------------------------------

export interface TreeNode {
  name: string;
  value: number;
  /** Parent group (the colour); the node's own name when flat. */
  group: string;
  children?: TreeNode[];
}

/**
 * Rows → treemap nodes. With `parent`: one node per parent (largest first,
 * past `maxGroups - 1` folded into "Other"), children largest first. Without:
 * a flat list. Non-positive values are dropped (area cannot be negative).
 */
export function treemapNodes(rows: Row[], category: string, value: string, parent?: string, maxGroups = 8): TreeNode[] {
  const leaf = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const v = toNum(r[value]);
    if (v === null || v <= 0) continue;
    const g = parent ? String(r[parent] ?? "—") : "";
    const c = String(r[category] ?? "—");
    const m = leaf.get(g) ?? new Map<string, number>();
    m.set(c, (m.get(c) ?? 0) + v);
    leaf.set(g, m);
  }
  if (!parent) {
    const m = leaf.get("") ?? new Map<string, number>();
    return [...m.entries()].map(([name, v]) => ({ name, value: v, group: name })).sort((a, b) => b.value - a.value);
  }
  let groups = [...leaf.entries()].map(([g, m]) => {
    const children = [...m.entries()].map(([name, v]) => ({ name, value: v, group: g })).sort((a, b) => b.value - a.value);
    return { name: g, group: g, value: children.reduce((s, c) => s + c.value, 0), children } as TreeNode;
  });
  groups.sort((a, b) => b.value - a.value);
  if (groups.length > maxGroups) {
    const keep = groups.slice(0, maxGroups - 1);
    const rest = groups.slice(maxGroups - 1);
    const children = rest.flatMap((g) => (g.children ?? []).map((c) => ({ ...c, name: `${g.name} · ${c.name}`, group: "Other" })));
    groups = [...keep, { name: "Other", group: "Other", value: rest.reduce((s, g) => s + g.value, 0), children }];
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Stacked bars
// ---------------------------------------------------------------------------

/** Each row's keys rescaled to shares of the row's absolute total (0..1). */
export function stackPercent(data: Row[], keys: string[]): Row[] {
  return data.map((r) => {
    const total = keys.reduce((s, k) => s + Math.abs(toNum(r[k]) ?? 0), 0);
    const out: Row = { ...r };
    keys.forEach((k) => {
      const v = toNum(r[k]);
      out[k] = v === null ? null : total ? v / total : 0;
    });
    return out;
  });
}

/** Rows ordered by the sum of `keys`, largest first. */
export function sortByTotal(data: Row[], keys: string[], direction: "asc" | "desc" = "desc"): Row[] {
  const total = (r: Row) => keys.reduce((s, k) => s + (toNum(r[k]) ?? 0), 0);
  return [...data].sort((a, b) => (direction === "desc" ? total(b) - total(a) : total(a) - total(b)));
}

// ---------------------------------------------------------------------------
// KPI sparkline and bullet
// ---------------------------------------------------------------------------

export interface SparkSeries {
  points: { x: string; v: number }[];
  last: number | null;
  first: number | null;
}

/** Time series for a KPI tile: rows sorted by x, nulls dropped; the tile's value is the last point. */
export function sparkSeries(rows: Row[], x: string, value: string): SparkSeries {
  const points = rows
    .map((r) => ({ x: String(r[x] ?? ""), v: toNum(r[value]) }))
    .filter((p): p is { x: string; v: number } => p.v !== null)
    .sort((a, b) => a.x.localeCompare(b.x));
  return { points, last: points.length ? points[points.length - 1].v : null, first: points.length ? points[0].v : null };
}

/** SVG polyline points for a sparkline in a `width` × `height` box (2px inset). */
export function sparkPath(values: number[], width: number, height: number): string {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = values.length > 1 ? (width - 4) / (values.length - 1) : 0;
  return values
    .map((v, i) => `${(2 + i * step).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`)
    .join(" ");
}

export interface Bullet {
  /** Value and target as fractions of the track (0..1). */
  valueAt: number;
  targetAt: number;
  met: boolean;
}

/** Bullet geometry: the track runs from 0 to 1.2 × max(value, target). */
export function bullet(value: number, target: number, upIsGood = true): Bullet {
  const top = Math.max(Math.abs(value), Math.abs(target)) * 1.2 || 1;
  return {
    valueAt: Math.min(1, Math.max(0, value / top)),
    targetAt: Math.min(1, Math.max(0, target / top)),
    met: upIsGood ? value >= target : value <= target,
  };
}

// ---------------------------------------------------------------------------
// Status (table cells, KPI targets)
// ---------------------------------------------------------------------------

export type Status = "good" | "warning" | "critical";

export interface RagRule {
  good: number;
  bad: number;
  /** Default true: higher is better (good ≥ `good`, critical ≤ `bad`). */
  upIsGood?: boolean;
}

/** Threshold status for a number. */
export function ragStatus(value: unknown, rule: RagRule): Status | null {
  const v = toNum(value);
  if (v === null) return null;
  if (rule.upIsGood === false) {
    if (v <= rule.good) return "good";
    if (v >= rule.bad) return "critical";
    return "warning";
  }
  if (v >= rule.good) return "good";
  if (v <= rule.bad) return "critical";
  return "warning";
}

const STATUS_WORDS: Record<string, Status> = {
  green: "good",
  good: "good",
  ok: "good",
  "on track": "good",
  fresh: "good",
  met: "good",
  low: "good",
  amber: "warning",
  yellow: "warning",
  warning: "warning",
  medium: "warning",
  "at risk": "warning",
  late: "warning",
  watch: "warning",
  red: "critical",
  bad: "critical",
  critical: "critical",
  high: "critical",
  stale: "critical",
  breach: "critical",
  "off track": "critical",
  missed: "critical",
};

/** Status for a label column (Green / Amber / Red, High / Medium / Low risk…); `map` overrides. */
export function statusFromText(value: unknown, map?: Record<string, Status>): Status | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  if (map && s in map) return map[s];
  return STATUS_WORDS[s.toLowerCase()] ?? null;
}

// ---------------------------------------------------------------------------
// Wide rows → long rows (waterfall / funnel `options.steps`), ratio cells
// ---------------------------------------------------------------------------

/** One step of a wide-form bridge or funnel: a measure column, or a total bar. */
export interface StepSpec {
  label: string;
  /** Measure column summed over the result rows; omit for a total that takes the running level. */
  column?: string;
  /** Flip the sign (costs stored as positive numbers in a bridge). */
  negate?: boolean;
  total?: boolean;
}

/** Parse `options.steps` (objects with label / column / negate / total; a bare string is a column). */
export function parseSteps(raw: unknown): StepSpec[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: StepSpec[] = [];
  for (const s of raw) {
    if (typeof s === "string") out.push({ label: s, column: s });
    else if (s && typeof s === "object") {
      const o = s as Record<string, unknown>;
      const column = typeof o.column === "string" ? o.column : undefined;
      const label = typeof o.label === "string" ? o.label : column;
      if (!label) continue;
      out.push({ label, column, negate: o.negate === true, total: o.total === true });
    }
  }
  return out.length ? out : null;
}

/**
 * Wide result rows (one column per measure) → long `{ step, value }` rows in
 * step order, each measure summed over all rows. A step without a column
 * yields a null value (a total that takes the running level).
 */
export function stepsToRows(rows: Row[], steps: StepSpec[]): Row[] {
  return steps.map((s) => {
    if (!s.column) return { step: s.label, value: null };
    let sum = 0;
    let any = false;
    for (const r of rows) {
      const v = toNum(r[s.column]);
      if (v !== null) {
        sum += v;
        any = true;
      }
    }
    return { step: s.label, value: any ? (s.negate ? -sum : sum) : null };
  });
}

/**
 * Ratio per group: Σ numerator / Σ denominator over the rows sharing the
 * `keys` values (e.g. failed lots / tested lots per plant × month), written to
 * `as`. The Query IR only aggregates, so a rate is summed in parts and divided
 * here; a zero denominator gives null.
 */
export function ratioRows(rows: Row[], keys: string[], numerator: string, denominator: string, as: string): Row[] {
  const groups = new Map<string, { row: Row; num: number; den: number }>();
  for (const r of rows) {
    const k = keys.map((key) => String(r[key] ?? "")).join("\u0000");
    const g = groups.get(k) ?? { row: Object.fromEntries(keys.map((key) => [key, r[key]])), num: 0, den: 0 };
    g.num += toNum(r[numerator]) ?? 0;
    g.den += toNum(r[denominator]) ?? 0;
    groups.set(k, g);
  }
  return [...groups.values()].map((g) => ({ ...g.row, [numerator]: g.num, [denominator]: g.den, [as]: g.den ? g.num / g.den : null }));
}

// ---------------------------------------------------------------------------
// Axis domains for scatter plots
// ---------------------------------------------------------------------------

/** 1, 2, 2.5 or 5 × 10^k: the smallest "nice" step ≥ raw. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}

/**
 * A padded domain on round ticks covering every value (and any reference
 * line), so dots on the extremes are never clipped at the plot edge.
 */
export function niceDomain(values: number[], ticks = 5, bounds: { min?: number; max?: number } = {}): { domain: [number, number]; ticks: number[] } {
  const vs = values.filter((v) => Number.isFinite(v));
  if (vs.length === 0) return { domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1] };
  let lo = Math.min(...vs);
  let hi = Math.max(...vs);
  if (lo === hi) {
    const d = Math.abs(lo) * 0.1 || 1;
    lo -= d;
    hi += d;
  }
  const pad = (hi - lo) * 0.06;
  const step = niceStep((hi - lo + 2 * pad) / (ticks - 1));
  // Padding never pushes the axis past a natural bound the data respects (0 for counts, 100% for rates).
  let start = Math.floor((lo - pad) / step) * step;
  let end = Math.ceil((hi + pad) / step) * step;
  if (bounds.min !== undefined && lo >= bounds.min) start = Math.max(start, Math.floor(bounds.min / step) * step);
  if (bounds.max !== undefined && hi <= bounds.max) end = Math.min(end, Math.ceil(bounds.max / step) * step);
  const out: number[] = [];
  for (let t = start; t <= end + step / 2; t += step) out.push(Number(t.toPrecision(12)));
  return { domain: [out[0], out[out.length - 1]], ticks: out };
}
