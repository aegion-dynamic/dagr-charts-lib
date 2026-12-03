/**
 * Themes resolve `{ palette: n }` and `{ token: name }` colours (library.md §4.3).
 * The default palette reuses the hex values the existing pages already use.
 */

export const THEME_TOKENS = [
  "positive",
  "negative",
  "neutral",
  "muted",
  "portfolio",
  "benchmark",
  "active",
  "grid",
  "axis",
  "text",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];

export type Theme = {
  name: string;
  /** Categorical palette; at least 8 slots. `{ palette: n }` wraps around. */
  palette: readonly string[];
  /** Semantic tokens. Every name in THEME_TOKENS is required; extra tokens are allowed. */
  tokens: Readonly<Record<ThemeToken, string> & Record<string, string>>;
  /** Default ranges for `{ scale: … }` colours when the spec gives no `range`. */
  scales: {
    sequential: readonly [string, string, string];
    diverging: readonly [string, string, string];
  };
};

export const defaultTheme: Theme = {
  name: "default",
  palette: ["#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47", "#2C7A7B", "#718096"],
  tokens: {
    positive: "#16a34a",
    negative: "#dc2626",
    neutral: "#4472C4",
    muted: "#94a3b8",
    portfolio: "#2C7A7B",
    benchmark: "#718096",
    active: "#ED7D31",
    grid: "#e5e7eb",
    axis: "#9ca3af",
    text: "#374151",
  },
  scales: {
    sequential: ["#eff6ff", "#60a5fa", "#1d4ed8"],
    diverging: ["#dc2626", "#f3f4f6", "#16a34a"],
  },
};

const registry = new Map<string, Theme>([[defaultTheme.name, defaultTheme]]);

export function registerTheme(theme: Theme): void {
  if (theme.palette.length < 8) {
    throw new Error(`Theme "${theme.name}" needs at least 8 palette slots (has ${theme.palette.length})`);
  }
  const missing = THEME_TOKENS.filter((t) => !theme.tokens[t]);
  if (missing.length) {
    throw new Error(`Theme "${theme.name}" is missing tokens: ${missing.join(", ")}`);
  }
  registry.set(theme.name, theme);
}

/** Unknown or absent refs fall back to the default theme. */
export function getTheme(ref?: string): Theme {
  return (ref !== undefined && registry.get(ref)) || defaultTheme;
}

export function hasTheme(ref: string): boolean {
  return registry.has(ref);
}
