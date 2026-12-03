// GENERATED FILE — do not edit by hand.
// Source: schemas/enterprise/dashboard.schema.json + query-ir.schema.json (+ common.schema.json).
// Regenerate: make bootstrap-typegen   (python -m dagr_bootstrap typegen)

/** Stable slug. Referenced by other files; never a database id. */
export type Key = string;

export type Tags = Key[];

export interface OrgUnitRef {
  orgUnit: Key;
}

export type ParamType = "string" | "number" | "integer" | "boolean" | "date" | "dateRange";

export type ParamName = string;

export type ColumnName = string;

export interface QueryIr {
  dataSource: string;
  version?: "current" | "latest" | number;
  dimensions?: ColumnName[];
  timeBucket?: {
    column: ColumnName;
    grain: "hour" | "day" | "week" | "month" | "quarter" | "year";
  };
  measures?: Array<{
    column: ColumnName;
    agg: "sum" | "avg" | "min" | "max" | "count" | "countDistinct" | "last" | "first";
    as?: ColumnName;
  }>;
  filters?: Array<{
    column: ColumnName;
    op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in" | "notIn" | "between" | "contains" | "isNull" | "notNull";
    /** Literal, or a $param reference (string starting with $). */
    value?: unknown;
    /** No value (null param) means no filter. */
    ignoreIfNull?: boolean;
  }>;
  orderBy?: Array<{
    column: ColumnName;
    dir?: "asc" | "desc";
  }>;
  limit?: number;
}

export interface Widget {
  /** <family>.<name>@<major>, e.g. chart.line@1 */
  type: string;
  title?: string;
  description?: string;
  data?: QueryIr;
  encoding?: Record<string, string>;
  options?: Record<string, unknown>;
  interactions?: Array<{
    /** Named `event`, not `on`, because YAML 1.1 parses a bare `on` key as a boolean. */
    event: "select" | "brush" | "click" | "hover";
    set?: {
      param: ParamName;
      from: string;
    };
    toggle?: boolean;
    navigate?: {
      page: string;
      params?: Record<string, unknown>;
    };
    /** Reserved for later milestones; the v1 renderer ignores them with a warning. */
    action?: "runPipeline" | "export" | "annotate" | "openRecord";
    actionParams?: Record<string, unknown>;
  }>;
  visibility?: {
    /** Tiny expression over params: ==, !=, in, != null, and, or. */
    when: string;
  };
  /** Filter widgets only: the parameter this widget writes. */
  param?: ParamName;
  compare?: {
    shift: {
      column: string;
      by: string;
    };
    show?: "percent" | "absolute" | "both";
  };
  /** Text widgets: Markdown with {{ $param }} substitution. */
  content?: string;
  layout?: {
    type: "grid" | "stack" | "split" | "tabs";
    columns?: number;
    gap?: string;
    rowHeight?: number;
    direction?: "row" | "column";
    sticky?: boolean;
    wrap?: boolean;
    ratio?: number[];
    resizable?: boolean;
    defaultSlot?: string;
    /** grid only: the number of rows the builder lays out (slots may sit in rows 1..rows). */
    rows?: number;
  };
  slots?: Slot[];
  /** pin@1 only: the widget this pin shows, taken live from another dashboard. */
  source?: {
    /** Key of the source dashboard. */
    dashboard: Key;
    /** <page>/<section>/<slot>[/<nested slot>…] inside the source dashboard. */
    widget: string;
    /** Values for the source dashboard's params in this pin (literals or $board_param references); unset params keep the source defaults. */
    params?: Record<string, unknown>;
    /** Show an 'Open dashboard' link to the source (carrying the pin's params). */
    link?: boolean;
  };
}

export interface Slot {
  name: string;
  size?: {
    colSpan?: number;
    rowSpan?: number;
    minHeight?: number;
  };
  visibility?: {
    /** Tiny expression over params: ==, !=, in, != null, and, or. */
    when: string;
  };
  widget: Widget;
  /** grid only: the slot's top-left cell (1-based); size.colSpan / rowSpan give its extent. Without it, slots flow in order. */
  position?: {
    col: number;
    row: number;
  };
}

export interface Section {
  key: Key;
  title?: string;
  description?: string;
  collapsible?: boolean;
  visibility?: {
    /** Tiny expression over params: ==, !=, in, != null, and, or. */
    when: string;
  };
  layout: {
    type: "grid" | "stack" | "split" | "tabs";
    columns?: number;
    gap?: string;
    rowHeight?: number;
    direction?: "row" | "column";
    sticky?: boolean;
    wrap?: boolean;
    ratio?: number[];
    resizable?: boolean;
    defaultSlot?: string;
    /** grid only: the number of rows the builder lays out (slots may sit in rows 1..rows). */
    rows?: number;
  };
  resetParams?: ParamName[];
  slots: Slot[];
}

export interface DashboardSpec {
  schemaVersion: 1;
  key: Key;
  title: string;
  description?: string;
  tags?: Tags;
  owner?: OrgUnitRef;
  theme?: "carbon-white" | "carbon-g10" | "carbon-g90" | "carbon-g100";
  /** Every data source this dashboard may query. */
  dataSources: Key[];
  params?: Record<string, {
    type: ParamType;
    default?: unknown;
    description?: string;
    multi?: boolean;
    urlKey?: string;
    persist?: "none" | "user";
    enum?: unknown[];
  }>;
  pages: Array<{
    key: Key;
    title: string;
    description?: string;
    params?: Record<string, {
      type: ParamType;
      default?: unknown;
      description?: string;
      multi?: boolean;
      urlKey?: string;
      persist?: "none" | "user";
      enum?: unknown[];
    }>;
    sections: Section[];
  }>;
}
