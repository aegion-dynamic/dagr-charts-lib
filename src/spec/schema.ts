/**
 * Zod schema for dagr-chart-spec v1 (library.md). This file is the single source of
 * truth: TypeScript types (types.ts) and the published JSON Schema
 * (spec/dagr-chart-spec.schema.json) are both derived from it.
 *
 * The schema is structural only. Cross-field rules (axis references, duplicate ids,
 * orientation, graph cycles, …) live in validate.ts.
 */
import { z } from "zod";

const nonEmpty = z.string().min(1);
const opacity = z.number().min(0).max(1);
const px = z.number().min(0);

// ---------------------------------------------------------------------------
// §4.1 Rows
// ---------------------------------------------------------------------------

export const ScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export const RowSchema = z.record(z.string(), ScalarSchema);

// ---------------------------------------------------------------------------
// §4.2 Format DSL
// ---------------------------------------------------------------------------

export const FORMAT_TYPES = ["number", "integer", "percent", "bps", "currency", "date", "string"] as const;

export const FormatSchema = z
  .object({
    type: z.enum(FORMAT_TYPES).optional(),
    basis: z.enum(["fraction", "points"]).optional(),
    decimals: z.number().int().min(0).max(20).optional(),
    signed: z.boolean().optional(),
    grouping: z.boolean().optional(),
    scale: z.number().optional(),
    prefix: z.string().optional(),
    suffix: z.string().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/, "currency must be an ISO 4217 code such as \"USD\"").optional(),
    dateFormat: z.string().optional(),
    nullText: z.string().optional(),
    locale: z.string().optional(),
  })
  .superRefine((f, ctx) => {
    if (f.type === "currency" && !f.currency) {
      ctx.addIssue({ code: "custom", path: ["currency"], message: 'format type "currency" needs a "currency" code' });
    }
  });

// ---------------------------------------------------------------------------
// §4.3 Colour
// ---------------------------------------------------------------------------
// Colour forms are strict objects: with stripping objects a union could accept a
// broken { scale, field, domain } as a plain { field } and silently drop the rest.

const PaletteColorSchema = z.strictObject({ palette: z.number().int().min(0) });
const TokenColorSchema = z.strictObject({ token: nonEmpty });

/** Colours that resolve to one value for the whole series (allowed inside a sign rule). */
export const FlatColorSchema = z.union([nonEmpty, PaletteColorSchema, TokenColorSchema], {
  error: "invalid colour: expected a CSS colour string, { palette: n } or { token: name }",
});

const FieldColorSchema = z.strictObject({ field: nonEmpty });

const SignColorSchema = z.strictObject({
  rule: z.literal("sign"),
  positive: FlatColorSchema,
  negative: FlatColorSchema,
  zero: FlatColorSchema.optional(),
});

const ScaleColorSchema = z
  .strictObject({
    scale: z.enum(["sequential", "diverging"]),
    field: nonEmpty,
    domain: z.array(z.number()).min(2).max(3),
    range: z.array(nonEmpty).min(2).max(3).optional(),
  })
  .superRefine((c, ctx) => {
    for (let i = 1; i < c.domain.length; i++) {
      if (c.domain[i] <= c.domain[i - 1]) {
        ctx.addIssue({ code: "custom", path: ["domain"], message: "colour scale domain must be strictly increasing" });
        break;
      }
    }
    if (c.scale === "diverging" && c.domain.length !== 3) {
      ctx.addIssue({ code: "custom", path: ["domain"], message: "diverging scale needs 3 domain stops [low, mid, high]" });
    }
    if (c.range && c.range.length !== c.domain.length) {
      ctx.addIssue({
        code: "custom",
        path: ["range"],
        message: `range has ${c.range.length} colours but domain has ${c.domain.length} stops`,
      });
    }
  });

const GradientColorSchema = z.strictObject({
  gradient: z.strictObject({
    from: nonEmpty,
    to: nonEmpty,
    direction: z.enum(["vertical", "horizontal"]).optional(),
  }),
});

/** Order matters: more specific object forms come first (scale before field). */
export const ColorSchema = z.union(
  [
    GradientColorSchema,
    ScaleColorSchema,
    SignColorSchema,
    FieldColorSchema,
    TokenColorSchema,
    PaletteColorSchema,
    nonEmpty,
  ],
  {
    error:
      "invalid colour: expected a CSS colour string, { palette }, { token }, { field }, { rule: \"sign\" }, { scale } or { gradient }",
  },
);

// ---------------------------------------------------------------------------
// §4.4 Axes
// ---------------------------------------------------------------------------

export const AXIS_SCALES = ["band", "point", "linear", "log", "sqrt", "time"] as const;
export const AXIS_POSITIONS = ["bottom", "top", "left", "right"] as const;

export const DomainBoundSchema = z.union([
  z.number(),
  z.enum(["auto", "dataMin", "dataMax"]),
  z.string().regex(/^data(Min|Max) [+-] \d+(\.\d+)?$/, 'expected "dataMin - n" or "dataMax + n"'),
]);
const DomainSchema = z.tuple([DomainBoundSchema, DomainBoundSchema]);

const TickIntervalSchema = z.union([
  z.number().int().min(0),
  z.enum(["preserveStart", "preserveEnd", "preserveStartEnd", "auto"]),
]);

export const TickSchema = z.object({
  format: FormatSchema.optional(),
  count: z.number().int().min(2).optional(),
  values: z.array(z.union([z.string(), z.number()])).optional(),
  interval: TickIntervalSchema.optional(),
  angle: z.number().min(-90).max(90).optional(),
  show: z.boolean().optional(),
});

export const AxisSchema = z.object({
  id: nonEmpty,
  position: z.enum(AXIS_POSITIONS),
  scale: z.enum(AXIS_SCALES),
  dataKey: nonEmpty.optional(),
  label: z.string().optional(),
  domain: DomainSchema.optional(),
  nice: z.boolean().optional(),
  reversed: z.boolean().optional(),
  hide: z.boolean().optional(),
  allowDecimals: z.boolean().optional(),
  unit: z.string().optional(),
  sort: z.enum(["asc", "desc", "none"]).optional(),
  tick: TickSchema.optional(),
  line: z.object({ show: z.boolean().optional(), color: ColorSchema.optional() }).optional(),
});

// ---------------------------------------------------------------------------
// §4.5 Series
// ---------------------------------------------------------------------------

export const CURVES = [
  "linear",
  "monotone",
  "monotoneX",
  "monotoneY",
  "natural",
  "step",
  "stepBefore",
  "stepAfter",
  "basis",
  "basisOpen",
  "basisClosed",
  "bump",
  "bumpX",
  "bumpY",
  "linearClosed",
] as const;

export const LABEL_POSITIONS = [
  "top",
  "bottom",
  "left",
  "right",
  "center",
  "inside",
  "outside",
  "insideStart",
  "insideEnd",
  "insideTop",
  "insideBottom",
  "insideLeft",
  "insideRight",
] as const;

export const LabelsSchema = z.object({
  show: z.boolean(),
  position: z.enum(LABEL_POSITIONS).optional(),
  format: FormatSchema.optional(),
});

const DotSchema = z.union([
  z.literal(false),
  z.object({ r: px.optional(), color: ColorSchema.optional() }),
]);

const CurveSchema = z.enum(CURVES);

const SeriesBaseSchema = z.object({
  id: nonEmpty.optional(),
  dataKey: nonEmpty,
  x: nonEmpty.optional(),
  y: nonEmpty.optional(),
  label: z.string().optional(),
  color: ColorSchema.optional(),
  format: FormatSchema.optional(),
  hidden: z.boolean().optional(),
  zIndex: z.number().optional(),
  legend: z.boolean().optional(),
  tooltip: z.boolean().optional(),
  labels: LabelsSchema.optional(),
});

export const BarSeriesSchema = SeriesBaseSchema.extend({
  mark: z.literal("bar"),
  stack: nonEmpty.optional(),
  radius: z.tuple([px, px, px, px]).optional(),
  size: z.number().positive().optional(),
  minPointSize: px.optional(),
  background: z.object({ color: ColorSchema }).optional(),
});

export const LineSeriesSchema = SeriesBaseSchema.extend({
  mark: z.literal("line"),
  curve: CurveSchema.optional(),
  strokeWidth: px.optional(),
  strokeDash: z.string().optional(),
  dot: DotSchema.optional(),
  activeDot: DotSchema.optional(),
  connectNulls: z.boolean().optional(),
});

export const AreaSeriesSchema = SeriesBaseSchema.extend({
  mark: z.literal("area"),
  stack: nonEmpty.optional(),
  curve: CurveSchema.optional(),
  strokeWidth: px.optional(),
  strokeDash: z.string().optional(),
  fill: ColorSchema.optional(),
  fillOpacity: opacity.optional(),
  baseValue: z.union([z.number(), z.enum(["dataMin", "dataMax"])]).optional(),
  connectNulls: z.boolean().optional(),
});

export const ScatterSeriesSchema = SeriesBaseSchema.extend({
  mark: z.literal("scatter"),
  z: z
    .object({
      dataKey: nonEmpty,
      range: z.tuple([px, px]).optional(),
      label: z.string().optional(),
    })
    .optional(),
  shape: z.enum(["circle", "square", "triangle", "diamond", "cross", "star"]).optional(),
  nameKey: nonEmpty.optional(),
  line: z.union([z.literal(false), z.object({ curve: CurveSchema.optional() })]).optional(),
});

export const ErrorBarSeriesSchema = SeriesBaseSchema.extend({
  mark: z.literal("errorBar"),
  of: nonEmpty,
  direction: z.enum(["x", "y"]),
  width: px.optional(),
  strokeWidth: px.optional(),
});

export const SeriesSchema = z.discriminatedUnion(
  "mark",
  [BarSeriesSchema, LineSeriesSchema, AreaSeriesSchema, ScatterSeriesSchema, ErrorBarSeriesSchema],
  { error: 'unknown or missing "mark": expected bar, line, area, scatter or errorBar' },
);

export const SeriesMetaSchema = z.record(
  z.string(),
  z.object({ label: z.string().optional(), color: ColorSchema.optional(), format: FormatSchema.optional() }),
);

// ---------------------------------------------------------------------------
// §4.7 References and annotations
// ---------------------------------------------------------------------------

const RefValueSchema = z.union([z.number(), z.string()]);

export const ReferenceSchema = z.discriminatedUnion(
  "mark",
  [
    z.object({
      mark: z.literal("line"),
      axis: nonEmpty,
      value: RefValueSchema,
      color: ColorSchema.optional(),
      strokeDash: z.string().optional(),
      label: z.string().optional(),
      labelPosition: z.enum(LABEL_POSITIONS).optional(),
    }),
    z.object({
      mark: z.literal("band"),
      axis: nonEmpty,
      from: RefValueSchema,
      to: RefValueSchema,
      color: ColorSchema.optional(),
      opacity: opacity.optional(),
      label: z.string().optional(),
    }),
    z.object({
      mark: z.literal("area"),
      x: z.tuple([RefValueSchema, RefValueSchema]),
      y: z.tuple([RefValueSchema, RefValueSchema]),
      xAxis: nonEmpty.optional(),
      yAxis: nonEmpty.optional(),
      color: ColorSchema.optional(),
      opacity: opacity.optional(),
      label: z.string().optional(),
    }),
    z.object({
      mark: z.literal("dot"),
      x: RefValueSchema,
      y: RefValueSchema,
      xAxis: nonEmpty.optional(),
      yAxis: nonEmpty.optional(),
      r: px.optional(),
      color: ColorSchema.optional(),
      label: z.string().optional(),
    }),
  ],
  { error: 'unknown or missing reference "mark": expected line, band, area or dot' },
);

export const LAYOUT_ANCHORS = ["center", "topLeft", "topRight", "bottomLeft", "bottomRight"] as const;

export const AnnotationSchema = z.object({
  text: nonEmpty,
  at: z.union(
    [
      z.strictObject({ x: RefValueSchema, y: RefValueSchema, xAxis: nonEmpty.optional(), yAxis: nonEmpty.optional() }),
      z.strictObject({ layout: z.enum(LAYOUT_ANCHORS) }),
    ],
    { error: "annotation \"at\" must be { x, y } or { layout }" },
  ),
  anchor: z.enum(["top", "bottom", "left", "right", "center"]).optional(),
  offset: z.tuple([z.number(), z.number()]).optional(),
});

// ---------------------------------------------------------------------------
// §4.8 Grid, legend, tooltip, brush, stack, animation
// ---------------------------------------------------------------------------

export const GridSchema = z.object({
  show: z.boolean().optional(),
  horizontal: z.boolean().optional(),
  vertical: z.boolean().optional(),
  color: ColorSchema.optional(),
  dash: z.string().optional(),
});

export const LegendSchema = z.object({
  show: z.boolean().optional(),
  position: z.enum(["top", "bottom", "left", "right"]).optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  layout: z.enum(["horizontal", "vertical"]).optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  interactive: z.boolean().optional(),
  iconType: z
    .enum(["line", "plainline", "square", "rect", "circle", "cross", "diamond", "star", "triangle", "wye", "none"])
    .optional(),
});

export const TooltipSchema = z.object({
  show: z.boolean().optional(),
  shared: z.boolean().optional(),
  cursor: z.boolean().optional(),
  groupBy: nonEmpty.optional(),
  order: z.enum(["series", "valueDesc", "valueAsc"]).optional(),
  includeZero: z.boolean().optional(),
  hideLabel: z.boolean().optional(),
  format: FormatSchema.optional(),
  labelFormat: FormatSchema.optional(),
});

export const BrushSchema = z.object({
  show: z.boolean(),
  dataKey: nonEmpty,
  height: z.number().positive().optional(),
  start: z.number().int().min(0).optional(),
  end: z.number().int().min(0).optional(),
  travellerWidth: z.number().positive().optional(),
});

export const StackSchema = z.object({
  offset: z.enum(["none", "expand", "sign", "silhouette", "wiggle"]).optional(),
  order: z.enum(["none", "ascending", "descending"]).optional(),
});

export const AnimationSchema = z.object({
  active: z.boolean().optional(),
  duration: px.optional(),
  easing: z.enum(["ease", "linear", "ease-in", "ease-out", "ease-in-out"]).optional(),
});

// ---------------------------------------------------------------------------
// §4.9 Layout, §4.10 Interactions
// ---------------------------------------------------------------------------

export const LayoutSchema = z.object({
  height: z.number().positive().optional(),
  minHeight: z.number().positive().optional(),
  aspect: z.number().positive().nullable().optional(),
  orientation: z.enum(["vertical", "horizontal"]).optional(),
  margin: z
    .object({ top: z.number().optional(), right: z.number().optional(), bottom: z.number().optional(), left: z.number().optional() })
    .optional(),
  barGap: z.union([z.number(), z.string()]).optional(),
  barCategoryGap: z.union([z.number(), z.string()]).optional(),
  syncId: nonEmpty.optional(),
  syncMethod: z.enum(["index", "value"]).optional(),
});

export const InteractionsSchema = z.object({
  select: z
    .object({
      enabled: z.boolean(),
      mode: z.enum(["single", "multi"]).optional(),
      field: nonEmpty.optional(),
      initial: z.array(z.union([z.string(), z.number()])).optional(),
    })
    .optional(),
  hover: z.object({ highlightSeries: z.boolean().optional(), dimOthers: z.boolean().optional() }).optional(),
  legend: z.object({ toggle: z.boolean().optional() }).optional(),
  brush: z.object({ emit: z.boolean().optional() }).optional(),
  drilldown: z.object({ paramKey: nonEmpty, target: z.string().optional() }).optional(),
});

// ---------------------------------------------------------------------------
// §3 Envelope
// ---------------------------------------------------------------------------

export const VersionSchema = z
  .string({
    error: (iss) => (iss.input === undefined ? 'required: "version" (e.g. "1.0.0")' : '"version" must be a string'),
  })
  .regex(/^1\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, 'unsupported version: this renderer accepts "1.x.y"');

/**
 * Fields shared by every kind. `version` is optional here so charts embedded in a
 * dashboard need not repeat it; DagrDocumentSchema requires it at the top level.
 */
const envelope = {
  $schema: z.string().optional(),
  version: VersionSchema.optional(),
  id: nonEmpty.optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  caption: z.string().optional(),
  themeRef: nonEmpty.optional(),
  layout: LayoutSchema.optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
};

// ---------------------------------------------------------------------------
// §5.1 cartesian
// ---------------------------------------------------------------------------

export const CartesianSpecSchema = z.object({
  ...envelope,
  kind: z.literal("cartesian"),
  data: z.array(RowSchema),
  axes: z.array(AxisSchema).min(1),
  series: z.array(SeriesSchema).min(1),
  seriesMeta: SeriesMetaSchema.optional(),
  references: z.array(ReferenceSchema).optional(),
  annotations: z.array(AnnotationSchema).optional(),
  grid: GridSchema.optional(),
  legend: LegendSchema.optional(),
  tooltip: TooltipSchema.optional(),
  brush: BrushSchema.optional(),
  stack: StackSchema.optional(),
  animation: AnimationSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.2 polar
// ---------------------------------------------------------------------------

const radiusSchema = z.union([px, z.string().regex(/^\d+(\.\d+)?%$/, 'expected a number or a percentage like "50%"')]);

export const PolarOptionsSchema = z.object({
  cx: radiusSchema.optional(),
  cy: radiusSchema.optional(),
  innerRadius: radiusSchema.optional(),
  outerRadius: radiusSchema.optional(),
  startAngle: z.number().optional(),
  endAngle: z.number().optional(),
  angleAxis: z
    .object({ dataKey: nonEmpty, scale: z.enum(["band", "point", "linear"]).optional(), tick: TickSchema.optional() })
    .optional(),
  radiusAxis: z
    .object({ domain: DomainSchema.optional(), tick: TickSchema.optional(), hide: z.boolean().optional(), angle: z.number().optional() })
    .optional(),
  grid: z.object({ show: z.boolean().optional(), type: z.enum(["polygon", "circle"]).optional() }).optional(),
});

const polarSeriesBase = {
  id: nonEmpty.optional(),
  dataKey: nonEmpty,
  label: z.string().optional(),
  color: ColorSchema.optional(),
  format: FormatSchema.optional(),
  hidden: z.boolean().optional(),
  legend: z.boolean().optional(),
  tooltip: z.boolean().optional(),
};

export const PieSeriesSchema = z.object({
  ...polarSeriesBase,
  mark: z.literal("pie"),
  nameKey: nonEmpty,
  padAngle: px.optional(),
  cornerRadius: px.optional(),
  innerRadius: radiusSchema.optional(),
  outerRadius: radiusSchema.optional(),
  activeShape: z.boolean().optional(),
  labels: z
    .object({
      show: z.boolean(),
      position: z.enum(["inside", "outside"]).optional(),
      format: FormatSchema.optional(),
      line: z.boolean().optional(),
    })
    .optional(),
});

export const RadarSeriesSchema = z.object({
  ...polarSeriesBase,
  mark: z.literal("radar"),
  fillOpacity: opacity.optional(),
  dot: DotSchema.optional(),
});

export const RadialBarSeriesSchema = z.object({
  ...polarSeriesBase,
  mark: z.literal("radialBar"),
  background: z.object({ color: ColorSchema }).optional(),
  cornerRadius: px.optional(),
  labels: LabelsSchema.optional(),
});

export const PolarSeriesSchema = z.discriminatedUnion(
  "mark",
  [PieSeriesSchema, RadarSeriesSchema, RadialBarSeriesSchema],
  { error: 'unknown or missing "mark": expected pie, radar or radialBar' },
);

export const PolarSpecSchema = z.object({
  ...envelope,
  kind: z.literal("polar"),
  data: z.array(RowSchema),
  polar: PolarOptionsSchema.optional(),
  series: z.array(PolarSeriesSchema).min(1),
  seriesMeta: SeriesMetaSchema.optional(),
  legend: LegendSchema.optional(),
  tooltip: TooltipSchema.optional(),
  annotations: z.array(AnnotationSchema).optional(),
  animation: AnimationSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.3 hierarchy, §5.4 flow, §5.5 funnel
// ---------------------------------------------------------------------------

export const HierarchySpecSchema = z.object({
  ...envelope,
  kind: z.literal("hierarchy"),
  dataMode: z.literal("tree"),
  /** Root node. Key names are configurable, so the tree shape is checked in validate.ts. */
  data: z.record(z.string(), z.unknown()),
  hierarchy: z.object({
    mark: z.enum(["treemap", "sunburst"]),
    nameKey: nonEmpty.optional(),
    valueKey: nonEmpty.optional(),
    childrenKey: nonEmpty.optional(),
    maxDepth: z.number().int().min(1).optional(),
    color: ColorSchema.optional(),
    labels: LabelsSchema.optional(),
    aspectRatio: z.number().positive().optional(),
  }),
  tooltip: TooltipSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

const nodeIdSchema = z.union([nonEmpty, z.number().int().min(0)]);

export const FlowSpecSchema = z.object({
  ...envelope,
  kind: z.literal("flow"),
  dataMode: z.literal("graph"),
  data: z.object({
    nodes: z.array(z.looseObject({ id: nodeIdSchema, name: z.string().optional(), color: ColorSchema.optional() })).min(1),
    links: z.array(z.looseObject({ source: nodeIdSchema, target: nodeIdSchema, value: z.number().min(0) })),
  }),
  flow: z.object({
    mark: z.literal("sankey"),
    nodeWidth: z.number().positive().optional(),
    nodePadding: px.optional(),
    align: z.enum(["justify", "left", "right"]).optional(),
    nodeColor: ColorSchema.optional(),
    linkColor: ColorSchema.optional(),
    linkOpacity: opacity.optional(),
    labels: LabelsSchema.optional(),
  }),
  tooltip: TooltipSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

export const FunnelSpecSchema = z.object({
  ...envelope,
  kind: z.literal("funnel"),
  data: z.array(RowSchema),
  funnel: z.object({
    dataKey: nonEmpty,
    nameKey: nonEmpty,
    color: ColorSchema.optional(),
    labels: LabelsSchema.optional(),
    reversed: z.boolean().optional(),
  }),
  legend: LegendSchema.optional(),
  tooltip: TooltipSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.6 table
// ---------------------------------------------------------------------------

export const TableColumnSchema = z.object({
  key: nonEmpty,
  label: z.string().optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  width: z.number().positive().optional(),
  sticky: z.boolean().optional(),
  format: FormatSchema.optional(),
  color: ColorSchema.optional(),
  bar: z
    .object({
      show: z.boolean(),
      domain: z.tuple([z.number(), z.number()]).optional(),
      color: ColorSchema.optional(),
    })
    .optional(),
  sortable: z.boolean().optional(),
});

export const TableSpecSchema = z.object({
  ...envelope,
  kind: z.literal("table"),
  data: z.array(RowSchema),
  table: z.object({
    rowKey: nonEmpty.optional(),
    columns: z.array(TableColumnSchema).min(1),
    sort: z.object({ key: nonEmpty, dir: z.enum(["asc", "desc"]) }).optional(),
    sortable: z.boolean().optional(),
    density: z.enum(["compact", "normal"]).optional(),
    stripe: z.boolean().optional(),
    totals: z
      .object({
        show: z.boolean(),
        label: z.string().optional(),
        columns: z.record(z.string(), z.enum(["sum", "mean", "none"])).optional(),
      })
      .optional(),
    pageSize: z.number().int().positive().optional(),
    emptyText: z.string().optional(),
  }),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.8 process
// ---------------------------------------------------------------------------

export const STAGE_TONES = ["neutral", "good", "warning", "critical"] as const;

/** A stage: its id (the value rows carry in `stageKey`), or an object with placement and tone. */
export const ProcessStageSchema = z.union(
  [
    nonEmpty,
    z.strictObject({
      id: nonEmpty,
      label: z.string().optional(),
      /** 0-based column; stages sharing a column stack. Default: the previous stage's column + 1. */
      column: z.number().int().min(0).optional(),
      tone: z.enum(STAGE_TONES).optional(),
      color: FlatColorSchema.optional(),
    }),
  ],
  { error: "invalid stage: expected a stage id or { id, label?, column?, tone?, color? }" },
);

export const ProcessTransitionSchema = z.object({
  from: nonEmpty,
  to: nonEmpty,
  label: z.string().optional(),
});

export const ProcessSpecSchema = z.object({
  ...envelope,
  kind: z.literal("process"),
  /** One row per item; `stageKey` says which stage it is in. */
  data: z.array(RowSchema),
  process: z.object({
    stageKey: nonEmpty,
    itemKey: nonEmpty.optional(),
    detailKey: nonEmpty.optional(),
    stages: z.array(ProcessStageSchema).min(1).optional(),
    transitions: z.array(ProcessTransitionSchema).optional(),
    maxItems: z.number().int().positive().optional(),
    showShare: z.boolean().optional(),
    unmapped: z.enum(["note", "hide"]).optional(),
  }),
  tooltip: TooltipSchema.optional(),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.9 events
// ---------------------------------------------------------------------------

/** Most severe first. */
export const SEVERITY_LEVELS = ["critical", "error", "warning", "info", "debug"] as const;

export const EventsSpecSchema = z.object({
  ...envelope,
  kind: z.literal("events"),
  /** One row per event. */
  data: z.array(RowSchema),
  events: z.object({
    timeKey: nonEmpty,
    severityKey: nonEmpty,
    messageKey: nonEmpty,
    sourceKey: nonEmpty.optional(),
    /** Raw severity value (matched case-insensitively) → level; wins over the built-in reading. */
    severityMap: z.record(z.string(), z.enum(SEVERITY_LEVELS)).optional(),
    order: z.enum(["desc", "asc", "data"]).optional(),
    timeFormat: FormatSchema.optional(),
    pageSize: z.number().int().positive().optional(),
    search: z.boolean().optional(),
    levelFilter: z.boolean().optional(),
    wrap: z.boolean().optional(),
    emptyText: z.string().optional(),
  }),
  interactions: InteractionsSchema.optional(),
});

// ---------------------------------------------------------------------------
// §5.7 dashboard
// ---------------------------------------------------------------------------

/** Every kind that may appear on its own or inside a dashboard item. */
export const ChartSpecSchema = z.discriminatedUnion(
  "kind",
  [
    CartesianSpecSchema,
    PolarSpecSchema,
    HierarchySpecSchema,
    FlowSpecSchema,
    FunnelSpecSchema,
    TableSpecSchema,
    ProcessSpecSchema,
    EventsSpecSchema,
  ],
  { error: 'unknown or missing "kind": expected cartesian, polar, hierarchy, flow, funnel, table, process or events' },
);

export const EVENT_TYPES = ["select", "hover", "legend", "range", "drilldown"] as const;

export const DashboardItemSchema = z.object({
  id: nonEmpty,
  col: z.number().int().min(1),
  colStart: z.number().int().min(1).optional(),
  row: z.number().int().min(1).optional(),
  /** Inline chart document. Exactly one of `chart` / `src` (checked in validate.ts). */
  chart: ChartSpecSchema.optional(),
  /** URL returning a chart document; `{params.name}` placeholders are filled from dashboard params. */
  src: nonEmpty.optional(),
  bind: z
    .record(
      z.string(),
      z.object({ from: nonEmpty, event: z.enum(EVENT_TYPES), path: nonEmpty }),
    )
    .optional(),
});

export const DashboardSpecSchema = z.object({
  ...envelope,
  kind: z.literal("dashboard"),
  grid: z.object({ columns: z.number().int().min(1).max(48).optional(), gap: px.optional() }).optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  items: z.array(DashboardItemSchema).min(1),
});

export const DagrSpecSchema = z.discriminatedUnion(
  "kind",
  [
    CartesianSpecSchema,
    PolarSpecSchema,
    HierarchySpecSchema,
    FlowSpecSchema,
    FunnelSpecSchema,
    TableSpecSchema,
    ProcessSpecSchema,
    EventsSpecSchema,
    DashboardSpecSchema,
  ],
  { error: 'unknown or missing "kind": expected cartesian, polar, hierarchy, flow, funnel, table, process, events or dashboard' },
);

/** A top-level document: any kind, with `version` required. */
export const DagrDocumentSchema = DagrSpecSchema.and(z.object({ version: VersionSchema }));
