/**
 * TypeScript types for dagr-chart-spec v1, derived from the Zod schema so the two
 * can never drift. See library.md for field-level documentation.
 */
import type { z } from "zod";
import type * as S from "./schema";

export type Scalar = z.infer<typeof S.ScalarSchema>;
export type Row = z.infer<typeof S.RowSchema>;
export type Format = z.infer<typeof S.FormatSchema>;
export type FormatType = Format["type"] & string;

export type FlatColor = z.infer<typeof S.FlatColorSchema>;
export type Color = z.infer<typeof S.ColorSchema>;

export type DomainBound = z.infer<typeof S.DomainBoundSchema>;
export type Tick = z.infer<typeof S.TickSchema>;
export type Axis = z.infer<typeof S.AxisSchema>;
export type AxisScale = Axis["scale"];
export type AxisPosition = Axis["position"];

export type Labels = z.infer<typeof S.LabelsSchema>;
export type BarSeries = z.infer<typeof S.BarSeriesSchema>;
export type LineSeries = z.infer<typeof S.LineSeriesSchema>;
export type AreaSeries = z.infer<typeof S.AreaSeriesSchema>;
export type ScatterSeries = z.infer<typeof S.ScatterSeriesSchema>;
export type ErrorBarSeries = z.infer<typeof S.ErrorBarSeriesSchema>;
export type Series = z.infer<typeof S.SeriesSchema>;
export type Mark = Series["mark"];
export type Curve = (typeof S.CURVES)[number];
export type SeriesMeta = z.infer<typeof S.SeriesMetaSchema>;

export type Reference = z.infer<typeof S.ReferenceSchema>;
export type Annotation = z.infer<typeof S.AnnotationSchema>;
export type Grid = z.infer<typeof S.GridSchema>;
export type Legend = z.infer<typeof S.LegendSchema>;
export type Tooltip = z.infer<typeof S.TooltipSchema>;
export type Brush = z.infer<typeof S.BrushSchema>;
export type Stack = z.infer<typeof S.StackSchema>;
export type Animation = z.infer<typeof S.AnimationSchema>;
export type Layout = z.infer<typeof S.LayoutSchema>;
export type Interactions = z.infer<typeof S.InteractionsSchema>;

export type CartesianSpec = z.infer<typeof S.CartesianSpecSchema>;
export type PolarOptions = z.infer<typeof S.PolarOptionsSchema>;
export type PieSeries = z.infer<typeof S.PieSeriesSchema>;
export type RadarSeries = z.infer<typeof S.RadarSeriesSchema>;
export type RadialBarSeries = z.infer<typeof S.RadialBarSeriesSchema>;
export type PolarSeries = z.infer<typeof S.PolarSeriesSchema>;
export type PolarSpec = z.infer<typeof S.PolarSpecSchema>;
export type HierarchySpec = z.infer<typeof S.HierarchySpecSchema>;
export type FlowSpec = z.infer<typeof S.FlowSpecSchema>;
export type FunnelSpec = z.infer<typeof S.FunnelSpecSchema>;
export type TableColumn = z.infer<typeof S.TableColumnSchema>;
export type TableSpec = z.infer<typeof S.TableSpecSchema>;
export type ProcessStage = z.infer<typeof S.ProcessStageSchema>;
export type ProcessTransition = z.infer<typeof S.ProcessTransitionSchema>;
export type StageTone = (typeof S.STAGE_TONES)[number];
export type ProcessSpec = z.infer<typeof S.ProcessSpecSchema>;
export type SeverityLevel = (typeof S.SEVERITY_LEVELS)[number];
export type EventsSpec = z.infer<typeof S.EventsSpecSchema>;
export type DashboardItem = z.infer<typeof S.DashboardItemSchema>;
export type DashboardSpec = z.infer<typeof S.DashboardSpecSchema>;

/** Any non-dashboard kind (what a dashboard item may contain). */
export type ChartSpec = z.infer<typeof S.ChartSpecSchema>;
/** Any kind, `version` optional (embedded). */
export type AnySpec = z.infer<typeof S.DagrSpecSchema>;
/** A validated top-level document. */
export type DagrSpec = z.infer<typeof S.DagrDocumentSchema>;
export type Kind = AnySpec["kind"];

export type EventType = (typeof S.EVENT_TYPES)[number];

/** Renderer → page event contract (library.md §4.10). */
export type DagrChartEvent =
  | { type: "select"; chartId: string; selected: Array<{ rowIndex: number; row: Row; seriesId?: string }> }
  | { type: "hover"; chartId: string; rowIndex: number | null; seriesId?: string }
  | { type: "legend"; chartId: string; seriesId: string; hidden: boolean }
  | { type: "range"; chartId: string; start: number; end: number; startValue: unknown; endValue: unknown }
  | { type: "drilldown"; chartId: string; params: Record<string, unknown>; target?: string };
