/**
 * @dagr/charts-lib. Subpath imports keep apps from pulling in what they don't use:
 *   @dagr/charts-lib/spec        dagr-chart-spec: schema, types, parseSpec / validateSpec, format, colour, themes
 *   @dagr/charts-lib/widgets     dashboard widget catalogue (catalogue.json) and lookups
 *   @dagr/charts-lib/logic       React-free chart logic (binning, severities, waterfalls, heatmaps, formatting)
 *   @dagr/charts-lib/components  React chart components (Recharts 3)
 *   @dagr/charts-lib/theme.css   Carbon tokens, Tailwind mapping and the chart palette
 * The root re-exports the spec and the catalogue only.
 */
export * from "./spec";
export * from "./widgets";
