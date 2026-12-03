/**
 * Zod schema for catalogue.json: the dashboard widget catalogue (one entry per widget type).
 * The JSON is the source of truth that builders, validators (TS and Python) and docs read.
 */
import { z } from "zod";

export const COLUMN_ROLES = ["time", "dimension", "measure", "id"] as const;
export const WIDGET_GROUPS = ["Numbers", "Charts", "Tables", "Filters", "Text", "Layout"] as const;
export const CHART_KINDS = ["cartesian", "polar", "hierarchy", "flow", "funnel", "table", "process", "events"] as const;

const role = z.enum(COLUMN_ROLES);
const name = z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/);

export const ChannelMetaSchema = z.strictObject({
  name,
  label: z.string().min(1),
  /** "dimension": grouped by (a time column on a time-capable channel is bucketed); "measure": aggregated. */
  kind: z.enum(["dimension", "measure"]),
  required: z.boolean(),
  /** Column roles the builder offers for this channel. */
  roles: z.array(role).min(1),
});

export const OptionMetaSchema = z.strictObject({
  name,
  label: z.string().min(1),
  kind: z.enum(["select", "boolean", "number", "text"]),
  values: z.array(z.string()).optional(),
});

export const WidgetValidationSchema = z.strictObject({
  /** Writes a dashboard param; must name one. */
  filter: z.boolean().optional(),
  /** Must have a `data` query (filter.select may use options.values instead). */
  needsData: z.boolean().optional(),
  /** Accepts options.ratio { numerator, denominator }. */
  ratio: z.boolean().optional(),
  /** Column roles each channel accepts (validator). */
  encodingRoles: z.record(name, z.array(role).min(1)).optional(),
  /** Channels it needs: one of each list. */
  requiredEncoding: z.array(z.array(name).min(1)).optional(),
});

export const WidgetEntrySchema = z.strictObject({
  /** `<family>@<major>` as written in dashboard YAML. */
  type: z.string().regex(/^[a-z][A-Za-z.]*@\d+$/),
  family: z.string().min(1),
  label: z.string().min(1),
  group: z.enum(WIDGET_GROUPS),
  description: z.string().min(1),
  /** Exported React component in @dagr/charts-lib/components, or null when the app renders it. */
  component: z.string().nullable(),
  /** The dagr-chart-spec kind this widget corresponds to (docs/mapping.md), or null when the spec has none. */
  chartKind: z.enum(CHART_KINDS).nullable(),
  /** Offered in the dashboard builder palette. */
  palette: z.boolean(),
  defaultSize: z.strictObject({ w: z.number().int().positive(), h: z.number().int().positive() }).optional(),
  usesData: z.boolean().optional(),
  /** Rows a bound query returns by default. */
  limit: z.number().int().positive().optional(),
  /** Reads raw rows: channels only name columns; nothing is grouped or aggregated. */
  raw: z
    .strictObject({ orderBy: z.strictObject({ channel: name, dir: z.enum(["asc", "desc"]) }).optional() })
    .optional(),
  filter: z.strictObject({ paramType: z.enum(["string", "dateRange"]), multi: z.boolean().optional() }).optional(),
  channels: z.array(ChannelMetaSchema).optional(),
  options: z.array(OptionMetaSchema).optional(),
  /** Fields a new widget of this type starts with (besides `type`). */
  defaults: z.record(z.string(), z.unknown()).optional(),
  validation: WidgetValidationSchema,
});

export const CatalogueSchema = z
  .strictObject({
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    groups: z.array(z.enum(WIDGET_GROUPS)),
    widgets: z.array(WidgetEntrySchema).min(1),
  })
  .superRefine((c, ctx) => {
    const seen = new Set<string>();
    c.widgets.forEach((w, i) => {
      if (seen.has(w.family)) ctx.addIssue({ code: "custom", path: ["widgets", i, "family"], message: `duplicate family "${w.family}"` });
      seen.add(w.family);
      if (w.type.split("@")[0] !== w.family) ctx.addIssue({ code: "custom", path: ["widgets", i, "type"], message: "type must start with the family" });
      const channels = new Set((w.channels ?? []).map((ch) => ch.name));
      for (const alts of w.validation.requiredEncoding ?? []) {
        if (channels.size && !alts.some((a) => channels.has(a))) {
          ctx.addIssue({ code: "custom", path: ["widgets", i, "validation", "requiredEncoding"], message: `no channel among ${alts.join(", ")}` });
        }
      }
      if (w.palette && (!w.defaultSize || !w.channels || !w.options)) {
        ctx.addIssue({ code: "custom", path: ["widgets", i], message: "palette widgets need defaultSize, channels and options" });
      }
    });
  });

export type ColumnRole = (typeof COLUMN_ROLES)[number];
export type WidgetGroup = (typeof WIDGET_GROUPS)[number];
export type ChannelMeta = z.infer<typeof ChannelMetaSchema>;
export type OptionMeta = z.infer<typeof OptionMetaSchema>;
export type WidgetEntry = z.infer<typeof WidgetEntrySchema>;
export type Catalogue = z.infer<typeof CatalogueSchema>;

export function buildCatalogueJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(CatalogueSchema, { target: "draft-2020-12", io: "input" }),
    $id: "https://dagr.dev/schemas/widget-catalogue/1.0.json",
    title: "DAGR dashboard widget catalogue",
  };
}
