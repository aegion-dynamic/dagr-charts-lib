/**
 * Dashboard renderer contract (M4). The single interface between the renderer
 * core (spec walking, params, queries, layouts, interactions) and the widgets.
 * Spec: docs/dagr/enterprise-config/03-dashboards-and-charts.md.
 *
 * Rules:
 *   - Widgets are presentational: they never fetch, never read the URL, never
 *     know about interactions. They render `data`, write their own `param`
 *     through `setParam` (filters only) and report user gestures through `emit`.
 *   - The renderer resolves `$param` references, runs every query, evaluates
 *     visibility, maps emitted gestures to `interactions[]` (set / toggle /
 *     navigate) and owns the URL.
 *   - Additive changes only; widgets and the core are built separately.
 */
import type { ComponentType, ReactNode } from "react";

import type { DashboardSpec, QueryIr, Section, Slot, Widget } from "./dashboard-spec";

// ---------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------

/** Resolved date range; ISO dates (YYYY-MM-DD), inclusive. `preset` is kept for display. */
export interface DateRangeValue {
  start: string;
  end: string;
  preset?: DateRangePreset;
}

export type DateRangePreset = "last7d" | "last30d" | "last90d" | "mtd" | "qtd" | "ytd" | "custom";

export type ParamValue = string | number | boolean | string[] | DateRangeValue | null;

/** Read-only view of the params a widget references (resolved; date-range presets already expanded). */
export type ParamSnapshot = Readonly<Record<string, ParamValue>>;

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export interface QueryColumn {
  name: string;
  type?: string;
  role?: "time" | "dimension" | "measure" | "id";
  format?: string;
  /** Declared unit; an ISO 4217 code (e.g. OMR) sets the currency of `format: currency` values. */
  unit?: string;
}

export type Row = Record<string, unknown>;

export interface QueryState<R extends Row = Row> {
  status: "idle" | "loading" | "success" | "error";
  rows: R[];
  columns: QueryColumn[];
  error?: string;
  /** True when the server truncated the rows to the query's limit. */
  truncated?: boolean;
  refetch: () => void;
}

/** Executes a fully resolved Query IR (no `$param` left). Swappable: Phase 2 stub, Phase 4.2 data-source service. */
export type QueryExecutor = (ir: QueryIr) => Promise<{ rows: Row[]; columns: QueryColumn[]; truncated?: boolean }>;

// ---------------------------------------------------------------------------
// Interactions
// ---------------------------------------------------------------------------

export type InteractionEvent = "select" | "brush" | "click" | "hover";

/**
 * What a widget reports for a gesture, keyed by the names `interactions[].set.from`
 * uses: encoding channels as `encoding.<channel>` (e.g. `encoding.x`) and result
 * columns as `column.<name>`. A brush reports a range: `{ "encoding.x": [from, to] }`.
 * A select on the already-selected datum reports the same payload again; the
 * renderer applies `toggle`.
 */
export type InteractionPayload = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Widgets
// ---------------------------------------------------------------------------

export interface WidgetProps<S extends Widget = Widget> {
  /** The widget's spec node, unchanged (strings may contain `$param` / `{{ $param }}`; use `resolveText`). */
  spec: S;
  /** Result of `spec.data` with params substituted. `idle` when the widget has no `data`. */
  data: QueryState;
  /** KPI only: result of the `compare.shift`-ed query, when `spec.compare` is set. */
  compareData?: QueryState;
  /** The params this widget references, resolved. */
  params: ParamSnapshot;
  /** Filter widgets: write the widget's own `spec.param`. Other widgets must not call it. */
  setParam: (name: string, value: ParamValue) => void;
  /**
   * Filter widgets: the declaration of `spec.param` (page params shadow
   * dashboard params), so e.g. `filter.select` knows the param is `multi`.
   * Optional; widgets fall back to `options` and the current value's shape.
   */
  paramSpec?: NonNullable<DashboardSpec["params"]>[string];
  /** Report a gesture; the renderer applies `spec.interactions`. No-op when the widget declares none. */
  emit: (event: InteractionEvent, payload: InteractionPayload) => void;
  /**
   * Current values of params written by this widget's `select` interactions,
   * keyed by `set.from` (e.g. `{ "encoding.x": "AAPL" }`), so charts can
   * highlight the selected bar / slice / row. Empty when nothing is selected.
   */
  selection: InteractionPayload;
  /** Replaces `{{ $param }}`, `{{ $param.start }}`, `{{ $param.end }}` in a string with the current values. */
  resolveText: (template: string) => string;
  /** `container@1` only: renders `spec.layout` + `spec.slots` with the same renderer. */
  renderNested?: (layout: NonNullable<Widget["layout"]>, slots: Slot[]) => ReactNode;
  /** Height hint from `slot.size.minHeight` (px); charts should fill at least this. */
  minHeight?: number;
}

export type WidgetComponent = ComponentType<WidgetProps>;

export interface WidgetDefinition {
  /** `<family>.<name>@<major>`, e.g. `chart.bar@1`. */
  type: string;
  component: WidgetComponent;
  /** Human label for the Unknown fallback / builder later. */
  label: string;
  /** Whether the renderer should run `spec.data` for it (false for markdown, container, dateRange). */
  usesData: boolean;
  /** Filter widgets: the renderer drops filters on the widget's own `param` from its options query (unless `options.cascade`). */
  isFilter?: boolean;
}

/** Registry: `register` at module load (see components/dashboards/widgets/index.ts); `resolve` falls back to Unknown. */
export interface WidgetRegistry {
  register(def: WidgetDefinition): void;
  resolve(type: string): WidgetDefinition | undefined;
  list(): WidgetDefinition[];
}

/** Props of the fallback shown for an unregistered type. */
export interface UnknownWidgetProps {
  type: string;
}

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

export type LayoutSpec = Section["layout"];

/** One rendered slot handed to a layout: the layout only arranges, never renders widgets itself. */
export interface LayoutItem {
  name: string;
  size?: Slot["size"];
  /** Grid only: the slot's top-left cell (dashboard builder); absent = flows in order. */
  position?: Slot["position"];
  /** Widget title, for tabs labels. */
  title?: string;
  node: ReactNode;
}

export interface LayoutProps {
  layout: LayoutSpec;
  items: LayoutItem[];
  /** Tabs layout: the selected slot name (URL-synced by the renderer) and its setter. */
  activeItem?: string;
  onActiveItemChange?: (name: string) => void;
}

export type LayoutComponent = ComponentType<LayoutProps>;

// ---------------------------------------------------------------------------
// Formatting (shared by widgets)
// ---------------------------------------------------------------------------

/** `options.format` / `yFormat` values the widgets understand. */
export type ValueFormat = "currency" | "percent" | "integer" | "decimal" | "number" | "date" | "datetime";
