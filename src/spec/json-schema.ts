import { z } from "zod";
import * as S from "./schema";

export const SCHEMA_ID = "https://dagr.dev/schemas/chart-spec/1.0.json";

/**
 * Shared sub-schemas emitted once under `$defs` and referenced by name. Without
 * this, Zod inlines Color/Format at every use and the file grows past 1 MB.
 * A local registry (not `.meta({ id })`) keeps ids out of Zod's global registry,
 * which would throw on re-registration during Next.js hot reload.
 */
const NAMED: Array<[z.ZodType, string]> = [
  [S.FormatSchema, "Format"],
  [S.FlatColorSchema, "FlatColor"],
  [S.ColorSchema, "Color"],
  [S.DomainBoundSchema, "DomainBound"],
  [S.TickSchema, "Tick"],
  [S.AxisSchema, "Axis"],
  [S.LabelsSchema, "Labels"],
  [S.SeriesSchema, "Series"],
  [S.SeriesMetaSchema, "SeriesMeta"],
  [S.ReferenceSchema, "Reference"],
  [S.AnnotationSchema, "Annotation"],
  [S.GridSchema, "Grid"],
  [S.LegendSchema, "Legend"],
  [S.TooltipSchema, "Tooltip"],
  [S.BrushSchema, "Brush"],
  [S.StackSchema, "Stack"],
  [S.AnimationSchema, "Animation"],
  [S.LayoutSchema, "Layout"],
  [S.InteractionsSchema, "Interactions"],
  [S.RowSchema, "Row"],
  [S.VersionSchema, "Version"],
  [S.PolarOptionsSchema, "PolarOptions"],
  [S.PolarSeriesSchema, "PolarSeries"],
  [S.TableColumnSchema, "TableColumn"],
  [S.CartesianSpecSchema, "CartesianSpec"],
  [S.PolarSpecSchema, "PolarSpec"],
  [S.HierarchySpecSchema, "HierarchySpec"],
  [S.FlowSpecSchema, "FlowSpec"],
  [S.FunnelSpecSchema, "FunnelSpec"],
  [S.TableSpecSchema, "TableSpec"],
  [S.ChartSpecSchema, "ChartSpec"],
  [S.DashboardItemSchema, "DashboardItem"],
  [S.DashboardSpecSchema, "DashboardSpec"],
];

/**
 * JSON Schema (2020-12) for non-TypeScript producers such as the FastAPI backend.
 * Generated in "input" mode, so objects stay open: unknown fields are allowed here
 * and reported as warnings by parseSpec. Cross-field rules (validate.ts) are not
 * expressible in JSON Schema; run parseSpec for full validation.
 */
export function buildJsonSchema(): Record<string, unknown> {
  const metadata = z.registry<{ id: string }>();
  for (const [schema, id] of NAMED) metadata.add(schema, { id });

  const schema = z.toJSONSchema(S.DagrDocumentSchema, {
    io: "input",
    target: "draft-2020-12",
    metadata,
  }) as Record<string, unknown>;

  const { $schema, ...rest } = schema;
  return {
    $schema,
    $id: SCHEMA_ID,
    title: "dagr-chart-spec",
    description: "Library-neutral chart, table and dashboard documents. See library.md.",
    ...rest,
  };
}
