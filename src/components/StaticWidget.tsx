/** @jsxRuntime automatic @jsxImportSource react */
/**
 * Renders one widget from rows you already have, with no dashboard renderer: it keeps the
 * params the widget writes (filters) or selects (select interactions, with toggle) in local
 * state, and reports gestures through `onEvent`. For apps without a renderer, docs and tests.
 */
import { useMemo, useState } from "react";

import type { InteractionEvent, InteractionPayload, ParamValue, QueryColumn, QueryState, Row, WidgetComponent, WidgetProps } from "./contract";
import type { Widget } from "./dashboard-spec";
import { chartComponent } from "./registry";

export interface StaticWidgetProps {
  /** The widget spec, as in dashboard YAML (`type`, `encoding`, `options`, `interactions`, …). */
  spec: Widget;
  rows?: Row[];
  columns?: QueryColumn[];
  status?: QueryState["status"];
  error?: string;
  /** Overrides the component the catalogue names for `spec.type`. */
  component?: WidgetComponent;
  /** Initial params (filters, selections). */
  params?: Record<string, ParamValue>;
  onParamsChange?: (params: Record<string, ParamValue>) => void;
  onEvent?: (event: InteractionEvent, payload: InteractionPayload) => void;
  paramSpec?: WidgetProps["paramSpec"];
  minHeight?: number;
}

export function resolveTemplate(template: string, params: Record<string, ParamValue>): string {
  return template.replace(/\{\{\s*\$([a-z_][a-z0-9_]*)(?:\.(start|end))?\s*\}\}/gi, (_, name: string, part?: string) => {
    const v = params[name];
    if (v && typeof v === "object" && !Array.isArray(v)) return String(part === "start" ? v.start : v.end);
    if (Array.isArray(v)) return v.join(", ");
    return v == null ? "" : String(v);
  });
}

export function StaticWidget({
  spec,
  rows = [],
  columns = [],
  status = "success",
  error,
  component,
  params: initial = {},
  onParamsChange,
  onEvent,
  paramSpec,
  minHeight,
}: StaticWidgetProps) {
  const [params, setParams] = useState<Record<string, ParamValue>>(initial);
  const Component = component ?? chartComponent(spec.type);

  const update = (fn: (p: Record<string, ParamValue>) => Record<string, ParamValue>) =>
    setParams((p) => {
      const next = fn(p);
      onParamsChange?.(next);
      return next;
    });

  const data: QueryState = useMemo(() => ({ status, rows, columns, error, refetch: () => undefined }), [status, rows, columns, error]);

  if (!Component) {
    return <p className="type-body-01 text-cds-text-helper">No component for widget type “{spec.type}”.</p>;
  }

  const selection: InteractionPayload = {};
  for (const i of spec.interactions ?? []) {
    if (i.event === "select" && i.set && params[i.set.param] != null) selection[i.set.from] = params[i.set.param];
  }

  const emit = (event: InteractionEvent, payload: InteractionPayload) => {
    onEvent?.(event, payload);
    for (const i of spec.interactions ?? []) {
      if (i.event !== event || !i.set) continue;
      const value = payload[i.set.from] as ParamValue;
      update((p) => ({ ...p, [i.set!.param]: i.toggle && p[i.set!.param] === value ? null : value }));
    }
  };

  return (
    <Component
      spec={spec}
      data={data}
      params={params}
      setParam={(name, value) => update((p) => ({ ...p, [name]: value }))}
      paramSpec={paramSpec}
      emit={emit}
      selection={selection}
      resolveText={(t) => resolveTemplate(t, params)}
      minHeight={minHeight}
    />
  );
}
