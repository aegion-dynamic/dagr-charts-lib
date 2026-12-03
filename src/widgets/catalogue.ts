/** Typed access to catalogue.json, plus the lookups builders and validators need. */
import raw from "./catalogue.json";
import { CatalogueSchema, type Catalogue, type ColumnRole, type WidgetEntry } from "./catalogue-schema";

export const catalogue: Catalogue = CatalogueSchema.parse(raw);

const byFamily = new Map(catalogue.widgets.map((w) => [w.family, w]));

/** `chart.flow@1` or `chart.flow` → its entry. */
export function widgetEntry(typeOrFamily: string): WidgetEntry | undefined {
  return byFamily.get(typeOrFamily.split("@")[0]);
}

/** Every family the renderer knows (unknown ones get a placeholder). */
export function widgetFamilies(): Set<string> {
  return new Set(byFamily.keys());
}

/** Families that write a dashboard param. */
export function filterFamilies(): Set<string> {
  return new Set(catalogue.widgets.filter((w) => w.validation.filter).map((w) => w.family));
}

/** Families that accept options.ratio. */
export function ratioFamilies(): Set<string> {
  return new Set(catalogue.widgets.filter((w) => w.validation.ratio).map((w) => w.family));
}

/** Families that must have a `data` query. */
export function dataFamilies(): Set<string> {
  return new Set(catalogue.widgets.filter((w) => w.validation.needsData).map((w) => w.family));
}

/** family → channel → accepted column roles. */
export function encodingRoles(): Record<string, Record<string, Set<ColumnRole>>> {
  const out: Record<string, Record<string, Set<ColumnRole>>> = {};
  for (const w of catalogue.widgets) {
    const r = w.validation.encodingRoles;
    if (r) out[w.family] = Object.fromEntries(Object.entries(r).map(([ch, roles]) => [ch, new Set(roles)]));
  }
  return out;
}

/** family → channels it needs (one of each list). */
export function requiredEncoding(): Record<string, string[][]> {
  const out: Record<string, string[][]> = {};
  for (const w of catalogue.widgets) if (w.validation.requiredEncoding) out[w.family] = w.validation.requiredEncoding;
  return out;
}

/** Widgets offered in the builder palette, in catalogue order. */
export function paletteWidgets(): WidgetEntry[] {
  return catalogue.widgets.filter((w) => w.palette);
}
