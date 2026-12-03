/**
 * Colour resolution (library.md §4.3). Turns any `Color` form into a CSS colour
 * string for one series, row or cell.
 */
import { defaultTheme, type Theme } from "./theme";
import type { Color, FlatColor, Row } from "./types";

export type ColorContext = {
  theme?: Theme;
  /** Position of the series; used for the palette fallback when no colour is given. */
  seriesIndex?: number;
  /** Row being drawn; needed by `{ field }` and `{ scale }`. */
  row?: Row;
  /** Value being drawn (bar height, cell value); needed by `{ rule: "sign" }`. */
  value?: unknown;
  /** When set, `{ gradient }` resolves to `url(#gradientId)` instead of its `from` colour. */
  gradientId?: string;
};

export function paletteAt(theme: Theme, index: number): string {
  const n = theme.palette.length;
  return theme.palette[((index % n) + n) % n];
}

function tokenColor(theme: Theme, token: string): string {
  return theme.tokens[token] ?? theme.tokens.muted;
}

function flat(color: FlatColor, theme: Theme): string {
  if (typeof color === "string") return color;
  if ("palette" in color) return paletteAt(theme, color.palette);
  return tokenColor(theme, color.token);
}

function toNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** True for forms that give each row its own colour (`<Cell>` in Recharts). */
export function isPerRowColor(color: Color | undefined): boolean {
  return typeof color === "object" && ("field" in color || "rule" in color || "scale" in color);
}

export function isGradient(color: Color | undefined): color is { gradient: { from: string; to: string; direction?: "vertical" | "horizontal" } } {
  return typeof color === "object" && "gradient" in color;
}

/** Stable SVG id for a series gradient. */
export function gradientId(chartId: string, seriesId: string): string {
  return `dagr-grad-${chartId}-${seriesId}`.replace(/[^A-Za-z0-9_-]/g, "_");
}

export function resolveColor(color: Color | undefined, ctx: ColorContext = {}): string {
  const theme = ctx.theme ?? defaultTheme;
  if (color === undefined) return paletteAt(theme, ctx.seriesIndex ?? 0);
  if (typeof color === "string") return color;

  if ("gradient" in color) return ctx.gradientId ? `url(#${ctx.gradientId})` : color.gradient.from;

  if ("scale" in color) {
    const n = toNumber(ctx.row?.[color.field]);
    if (n === null) return tokenColor(theme, "muted");
    const defaults = color.scale === "diverging" ? theme.scales.diverging : theme.scales.sequential;
    const range =
      color.range ?? (color.domain.length === 3 ? [...defaults] : [defaults[0], defaults[2]]);
    return interpolateStops(n, color.domain, range);
  }

  if ("rule" in color) {
    const n = toNumber(ctx.value);
    if (n === null) return tokenColor(theme, "muted");
    if (n > 0) return flat(color.positive, theme);
    if (n < 0) return flat(color.negative, theme);
    return flat(color.zero ?? color.positive, theme);
  }

  if ("field" in color) {
    const v = ctx.row?.[color.field];
    return typeof v === "string" && v !== "" ? v : paletteAt(theme, ctx.seriesIndex ?? 0);
  }

  return flat(color, theme);
}

// ---------------------------------------------------------------------------
// Interpolation (hex only; non-hex stops snap to the nearest stop)
// ---------------------------------------------------------------------------

type RGBA = [number, number, number, number];

export function parseHex(color: string): RGBA | null {
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length <= 4) h = [...h].map((c) => c + c).join("");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) : 255];
}

function toHex([r, g, b, a]: RGBA): string {
  const hx = (v: number) => Math.round(v).toString(16).padStart(2, "0");
  return `#${hx(r)}${hx(g)}${hx(b)}${a < 255 ? hx(a) : ""}`;
}

export function mix(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return t < 0.5 ? a : b;
  return toHex([0, 1, 2, 3].map((i) => ca[i] + (cb[i] - ca[i]) * t) as RGBA);
}

export function interpolateStops(value: number, domain: readonly number[], range: readonly string[]): string {
  if (value <= domain[0]) return range[0];
  const last = domain.length - 1;
  if (value >= domain[last]) return range[last];
  for (let i = 0; i < last; i++) {
    if (value <= domain[i + 1]) {
      const t = (value - domain[i]) / (domain[i + 1] - domain[i]);
      return mix(range[i], range[i + 1], t);
    }
  }
  return range[last];
}
