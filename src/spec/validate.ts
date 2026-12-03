/**
 * Cross-field rules the structural schema can't express (library.md §4–§6, §11).
 * Runs only on documents that already passed DagrDocumentSchema.
 */
import { isPerRowColor } from "./color";
import type {
  AnySpec,
  Axis,
  CartesianSpec,
  ChartSpec,
  DashboardSpec,
  FlowSpec,
  FunnelSpec,
  HierarchySpec,
  EventsSpec,
  PolarSpec,
  ProcessSpec,
  ProcessStage,
  Row,
  Series,
  TableSpec,
} from "./types";

export type Issue = { path: string; message: string };

type Ctx = { errors: Issue[]; warnings: Issue[] };

const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function joinPath(base: string, ...parts: Array<string | number>): string {
  let p = base;
  for (const part of parts) {
    if (typeof part === "number") p += `[${part}]`;
    else if (!IDENT.test(part)) p += `[${JSON.stringify(part)}]`;
    else p += p ? `.${part}` : part;
  }
  return p;
}

// ---------------------------------------------------------------------------
// Helpers shared with the renderer
// ---------------------------------------------------------------------------

/** A series' id: explicit `id`, else its `dataKey`. */
export function seriesId(s: { id?: string; dataKey: string }): string {
  return s.id ?? s.dataKey;
}

/** A cartesian series' axis ids, with the "x" / "y" defaults applied. */
export function seriesAxes(s: Series): { x: string; y: string } {
  return { x: s.x ?? "x", y: s.y ?? "y" };
}

/** Axes that carry the categories / timeline (as opposed to measured values). */
export const INDEPENDENT_SCALES: ReadonlySet<Axis["scale"]> = new Set(["band", "point", "time"]);

export const isXPosition = (p: Axis["position"]) => p === "bottom" || p === "top";
export const isYPosition = (p: Axis["position"]) => p === "left" || p === "right";

function rowsHaveKey(rows: Row[], key: string): boolean {
  return rows.length === 0 || rows.some((r) => Object.prototype.hasOwnProperty.call(r, key));
}

function warnMissingKey(ctx: Ctx, rows: Row[], key: string | undefined, path: string, what: string) {
  if (key !== undefined && !rowsHaveKey(rows, key)) {
    ctx.warnings.push({ path, message: `${what} "${key}" is not present in any data row` });
  }
}

// ---------------------------------------------------------------------------
// cartesian
// ---------------------------------------------------------------------------

function checkCartesian(spec: CartesianSpec, base: string, ctx: Ctx) {
  const err = (path: string, message: string) => ctx.errors.push({ path, message });
  const horizontal = spec.layout?.orientation === "horizontal";

  const axes = new Map<string, Axis>();
  spec.axes.forEach((a, i) => {
    const p = joinPath(base, "axes", i);
    if (axes.has(a.id)) err(joinPath(p, "id"), `duplicate axis id "${a.id}"`);
    else axes.set(a.id, a);

    if (INDEPENDENT_SCALES.has(a.scale) && !a.dataKey) {
      err(joinPath(p, "dataKey"), `axis "${a.id}" with scale "${a.scale}" needs a dataKey`);
    }
    if (a.dataKey) warnMissingKey(ctx, spec.data, a.dataKey, joinPath(p, "dataKey"), "axis dataKey");

    const [lo, hi] = a.domain ?? [];
    if (a.scale === "log") {
      a.domain?.forEach((b, j) => {
        if (typeof b === "number" && b <= 0) err(joinPath(p, "domain", j), "log scale domain bounds must be > 0");
      });
    }
    if (typeof lo === "number" && typeof hi === "number" && lo >= hi) {
      err(joinPath(p, "domain"), `domain min (${lo}) must be less than max (${hi}); use "reversed" to flip an axis`);
    }
  });

  const series = new Map<string, Series>();
  const stacks = new Map<string, { mark: string; x: string; y: string; index: number }>();

  spec.series.forEach((s, i) => {
    const p = joinPath(base, "series", i);
    const id = seriesId(s);
    if (series.has(id)) {
      err(joinPath(p, s.id ? "id" : "dataKey"), `duplicate series id "${id}"; give one of them a distinct "id"`);
    } else series.set(id, s);

    warnMissingKey(ctx, spec.data, s.dataKey, joinPath(p, "dataKey"), "series dataKey");

    const { x, y } = seriesAxes(s);
    const xa = axes.get(x);
    const ya = axes.get(y);
    if (!xa) err(joinPath(p, "x"), `unknown axis "${x}"${s.x ? "" : ' (default); add an axis with id "x" or set "x"'}`);
    else if (!isXPosition(xa.position)) {
      err(joinPath(p, "x"), `axis "${x}" is positioned "${xa.position}"; a series' x axis must be at "bottom" or "top"`);
    }
    if (!ya) err(joinPath(p, "y"), `unknown axis "${y}"${s.y ? "" : ' (default); add an axis with id "y" or set "y"'}`);
    else if (!isYPosition(ya.position)) {
      err(joinPath(p, "y"), `axis "${y}" is positioned "${ya.position}"; a series' y axis must be at "left" or "right"`);
    }

    if (xa && ya) {
      if (s.mark === "scatter") {
        if (!xa.dataKey) err(joinPath(p, "x"), `scatter series needs its x axis "${x}" to have a dataKey`);
      } else if (s.mark !== "errorBar") {
        const indep = [xa, ya].filter((a) => INDEPENDENT_SCALES.has(a.scale));
        if (indep.length !== 1) {
          err(p, `${s.mark} series must use exactly one band/point/time axis (uses ${indep.length})`);
        } else if (horizontal && indep[0] !== ya) {
          err(p, 'with layout.orientation "horizontal" the band/point/time axis must be the series\' y axis (left/right)');
        } else if (!horizontal && indep[0] !== xa) {
          err(
            p,
            'the band/point/time axis must be the series\' x axis (bottom/top); set layout.orientation to "horizontal" for horizontal bars',
          );
        }
      }
    }

    if ((s.mark === "line" || s.mark === "area") && isPerRowColor(s.color)) {
      ctx.warnings.push({
        path: joinPath(p, "color"),
        message: `per-row colour is not supported on ${s.mark} series; use a single colour`,
      });
    }

    if ((s.mark === "bar" || s.mark === "area") && s.stack) {
      const prev = stacks.get(s.stack);
      if (!prev) stacks.set(s.stack, { mark: s.mark, x, y, index: i });
      else if (prev.mark !== s.mark) {
        err(joinPath(p, "stack"), `stack "${s.stack}" mixes ${prev.mark} (series[${prev.index}]) and ${s.mark}`);
      } else if (prev.x !== x || prev.y !== y) {
        err(joinPath(p, "stack"), `all series in stack "${s.stack}" must use the same axes`);
      }
    }
  });

  spec.series.forEach((s, i) => {
    if (s.mark !== "errorBar") return;
    const target = series.get(s.of);
    const p = joinPath(base, "series", i, "of");
    if (!target) err(p, `errorBar refers to unknown series "${s.of}"`);
    else if (target.mark !== "bar" && target.mark !== "line" && target.mark !== "scatter") {
      err(p, `errorBar can attach to bar, line or scatter series, not ${target.mark}`);
    }
  });

  for (const key of Object.keys(spec.seriesMeta ?? {})) {
    if (!series.has(key)) {
      ctx.warnings.push({ path: joinPath(base, "seriesMeta", key), message: `seriesMeta key "${key}" matches no series id` });
    }
  }

  const checkAxisRef = (id: string, path: string, defaulted: boolean) => {
    if (!axes.has(id)) err(path, `unknown axis "${id}"${defaulted ? " (default)" : ""}`);
  };

  spec.references?.forEach((r, i) => {
    const p = joinPath(base, "references", i);
    if (r.mark === "line" || r.mark === "band") checkAxisRef(r.axis, joinPath(p, "axis"), false);
    else {
      checkAxisRef(r.xAxis ?? "x", joinPath(p, "xAxis"), !r.xAxis);
      checkAxisRef(r.yAxis ?? "y", joinPath(p, "yAxis"), !r.yAxis);
    }
  });

  spec.annotations?.forEach((a, i) => {
    if (!("x" in a.at)) return;
    const p = joinPath(base, "annotations", i, "at");
    checkAxisRef(a.at.xAxis ?? "x", joinPath(p, "xAxis"), !a.at.xAxis);
    checkAxisRef(a.at.yAxis ?? "y", joinPath(p, "yAxis"), !a.at.yAxis);
  });

  if (spec.brush) {
    const ok = spec.axes.some((a) => INDEPENDENT_SCALES.has(a.scale) && a.dataKey === spec.brush!.dataKey);
    if (!ok) err(joinPath(base, "brush", "dataKey"), `brush dataKey "${spec.brush.dataKey}" must be the dataKey of a band/point/time axis`);
    const { start, end } = spec.brush;
    if (start !== undefined && end !== undefined && start > end) err(joinPath(base, "brush"), "brush start must be <= end");
  }

  warnMissingKey(ctx, spec.data, spec.tooltip?.groupBy, joinPath(base, "tooltip", "groupBy"), "tooltip groupBy");
  warnMissingKey(ctx, spec.data, spec.interactions?.select?.field, joinPath(base, "interactions", "select", "field"), "select field");
}

// ---------------------------------------------------------------------------
// polar / hierarchy / flow / funnel / table
// ---------------------------------------------------------------------------

function checkPolar(spec: PolarSpec, base: string, ctx: Ctx) {
  const ids = new Set<string>();
  const marks = new Set(spec.series.map((s) => s.mark));
  spec.series.forEach((s, i) => {
    const p = joinPath(base, "series", i);
    const id = seriesId(s);
    if (ids.has(id)) ctx.errors.push({ path: p, message: `duplicate series id "${id}"` });
    ids.add(id);
    warnMissingKey(ctx, spec.data, s.dataKey, joinPath(p, "dataKey"), "series dataKey");
    if (s.mark === "pie") warnMissingKey(ctx, spec.data, s.nameKey, joinPath(p, "nameKey"), "nameKey");
  });
  if (marks.has("pie") && marks.size > 1) {
    ctx.errors.push({ path: joinPath(base, "series"), message: "pie series cannot be mixed with radar or radialBar series" });
  }
  if (marks.has("radar") && !spec.polar?.angleAxis) {
    ctx.errors.push({ path: joinPath(base, "polar", "angleAxis"), message: "radar series need polar.angleAxis" });
  }
  if (spec.polar?.angleAxis) {
    warnMissingKey(ctx, spec.data, spec.polar.angleAxis.dataKey, joinPath(base, "polar", "angleAxis", "dataKey"), "angleAxis dataKey");
  }
  for (const key of Object.keys(spec.seriesMeta ?? {})) {
    if (!ids.has(key)) {
      ctx.warnings.push({ path: joinPath(base, "seriesMeta", key), message: `seriesMeta key "${key}" matches no series id` });
    }
  }
}

function checkHierarchy(spec: HierarchySpec, base: string, ctx: Ctx) {
  const nameKey = spec.hierarchy.nameKey ?? "name";
  const valueKey = spec.hierarchy.valueKey ?? "value";
  const childrenKey = spec.hierarchy.childrenKey ?? "children";

  const walk = (node: unknown, path: string, depth: number) => {
    if (depth > 64) {
      ctx.errors.push({ path, message: "tree is deeper than 64 levels" });
      return;
    }
    if (typeof node !== "object" || node === null || Array.isArray(node)) {
      ctx.errors.push({ path, message: "tree node must be an object" });
      return;
    }
    const n = node as Record<string, unknown>;
    if (typeof n[nameKey] !== "string") ctx.errors.push({ path: joinPath(path, nameKey), message: `node needs a string "${nameKey}"` });
    const value = n[valueKey];
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value) || value < 0)) {
      ctx.errors.push({ path: joinPath(path, valueKey), message: `"${valueKey}" must be a non-negative number` });
    }
    const children = n[childrenKey];
    if (children !== undefined && !Array.isArray(children)) {
      ctx.errors.push({ path: joinPath(path, childrenKey), message: `"${childrenKey}" must be an array` });
      return;
    }
    const kids = (children as unknown[] | undefined) ?? [];
    if (kids.length === 0 && value === undefined) {
      ctx.errors.push({ path, message: `leaf node needs a numeric "${valueKey}"` });
    }
    kids.forEach((c, i) => walk(c, joinPath(path, childrenKey, i), depth + 1));
  };

  walk(spec.data, joinPath(base, "data"), 0);
}

function checkFlow(spec: FlowSpec, base: string, ctx: Ctx) {
  const { nodes, links } = spec.data;
  const index = new Map<string | number, number>();
  nodes.forEach((n, i) => {
    if (index.has(n.id)) ctx.errors.push({ path: joinPath(base, "data", "nodes", i, "id"), message: `duplicate node id "${n.id}"` });
    else index.set(n.id, i);
  });

  const resolve = (ref: string | number): number | null => {
    const byId = index.get(ref);
    if (byId !== undefined) return byId;
    return typeof ref === "number" && ref < nodes.length ? ref : null;
  };

  const adj: number[][] = nodes.map(() => []);
  links.forEach((l, i) => {
    const p = joinPath(base, "data", "links", i);
    const s = resolve(l.source);
    const t = resolve(l.target);
    if (s === null) ctx.errors.push({ path: joinPath(p, "source"), message: `unknown node "${l.source}"` });
    if (t === null) ctx.errors.push({ path: joinPath(p, "target"), message: `unknown node "${l.target}"` });
    if (s !== null && t !== null) {
      if (s === t) ctx.errors.push({ path: p, message: "a link cannot connect a node to itself" });
      else adj[s].push(t);
    }
  });

  // Sankey layouts need an acyclic graph.
  const state = new Array<0 | 1 | 2>(nodes.length).fill(0);
  const stack: number[] = [];
  const visit = (u: number): number[] | null => {
    state[u] = 1;
    stack.push(u);
    for (const v of adj[u]) {
      if (state[v] === 1) return [...stack.slice(stack.indexOf(v)), v];
      if (state[v] === 0) {
        const cycle = visit(v);
        if (cycle) return cycle;
      }
    }
    stack.pop();
    state[u] = 2;
    return null;
  };
  for (let u = 0; u < nodes.length; u++) {
    if (state[u] !== 0) continue;
    const cycle = visit(u);
    if (cycle) {
      const names = cycle.map((i) => String(nodes[i].name ?? nodes[i].id)).join(" → ");
      ctx.errors.push({ path: joinPath(base, "data", "links"), message: `links form a cycle (${names}); sankey needs an acyclic graph` });
      break;
    }
  }
}

function checkFunnel(spec: FunnelSpec, base: string, ctx: Ctx) {
  warnMissingKey(ctx, spec.data, spec.funnel.dataKey, joinPath(base, "funnel", "dataKey"), "funnel dataKey");
  warnMissingKey(ctx, spec.data, spec.funnel.nameKey, joinPath(base, "funnel", "nameKey"), "funnel nameKey");
}

function checkTable(spec: TableSpec, base: string, ctx: Ctx) {
  const t = spec.table;
  const keys = new Set<string>();
  t.columns.forEach((c, i) => {
    const p = joinPath(base, "table", "columns", i);
    if (keys.has(c.key)) ctx.errors.push({ path: joinPath(p, "key"), message: `duplicate column key "${c.key}"` });
    keys.add(c.key);
    warnMissingKey(ctx, spec.data, c.key, joinPath(p, "key"), "column key");
    if (c.bar?.domain && c.bar.domain[0] >= c.bar.domain[1]) {
      ctx.errors.push({ path: joinPath(p, "bar", "domain"), message: "bar domain min must be less than max" });
    }
  });
  if (t.sort && !keys.has(t.sort.key)) {
    ctx.errors.push({ path: joinPath(base, "table", "sort", "key"), message: `sort key "${t.sort.key}" is not a column key` });
  }
  for (const k of Object.keys(t.totals?.columns ?? {})) {
    if (!keys.has(k)) ctx.errors.push({ path: joinPath(base, "table", "totals", "columns", k), message: `"${k}" is not a column key` });
  }
  warnMissingKey(ctx, spec.data, t.rowKey, joinPath(base, "table", "rowKey"), "rowKey");
  warnMissingKey(ctx, spec.data, spec.interactions?.select?.field, joinPath(base, "interactions", "select", "field"), "select field");
}

// ---------------------------------------------------------------------------
// process, events
// ---------------------------------------------------------------------------

/** A stage's id, whether it is written as a bare id or as an object. */
export function stageId(s: ProcessStage): string {
  return typeof s === "string" ? s : s.id;
}

function checkProcess(spec: ProcessSpec, base: string, ctx: Ctx) {
  const p = spec.process;
  const pp = (...parts: Array<string | number>) => joinPath(base, "process", ...parts);
  const ids = new Set<string>();
  (p.stages ?? []).forEach((st, i) => {
    const id = stageId(st);
    if (ids.has(id)) ctx.errors.push({ path: pp("stages", i), message: `duplicate stage id "${id}"` });
    ids.add(id);
  });
  if (p.transitions?.length && !p.stages) {
    ctx.errors.push({ path: pp("transitions"), message: 'transitions need declared "stages" to name' });
  } else {
    const seen = new Set<string>();
    (p.transitions ?? []).forEach((t, i) => {
      for (const end of ["from", "to"] as const) {
        if (!ids.has(t[end])) ctx.errors.push({ path: pp("transitions", i, end), message: `unknown stage "${t[end]}"` });
      }
      if (t.from === t.to) ctx.errors.push({ path: pp("transitions", i), message: "a transition cannot lead from a stage to itself" });
      const key = `${t.from}\u0000${t.to}`;
      if (seen.has(key)) ctx.errors.push({ path: pp("transitions", i), message: `duplicate transition "${t.from}" → "${t.to}"` });
      seen.add(key);
    });
  }
  warnMissingKey(ctx, spec.data, p.stageKey, pp("stageKey"), "stageKey");
  warnMissingKey(ctx, spec.data, p.itemKey, pp("itemKey"), "itemKey");
  warnMissingKey(ctx, spec.data, p.detailKey, pp("detailKey"), "detailKey");
}

function checkEvents(spec: EventsSpec, base: string, ctx: Ctx) {
  const e = spec.events;
  const ep = (...parts: string[]) => joinPath(base, "events", ...parts);
  warnMissingKey(ctx, spec.data, e.timeKey, ep("timeKey"), "timeKey");
  warnMissingKey(ctx, spec.data, e.severityKey, ep("severityKey"), "severityKey");
  warnMissingKey(ctx, spec.data, e.messageKey, ep("messageKey"), "messageKey");
  warnMissingKey(ctx, spec.data, e.sourceKey, ep("sourceKey"), "sourceKey");
  const lower = new Set<string>();
  for (const k of Object.keys(e.severityMap ?? {})) {
    if (k.trim() === "") ctx.errors.push({ path: ep("severityMap"), message: "severityMap keys must be non-empty" });
    else if (lower.has(k.toLowerCase())) ctx.errors.push({ path: ep("severityMap", k), message: `"${k}" is mapped twice (keys match case-insensitively)` });
    lower.add(k.toLowerCase());
  }
  if (e.timeFormat?.type && e.timeFormat.type !== "date" && e.timeFormat.type !== "string") {
    ctx.errors.push({ path: ep("timeFormat", "type"), message: 'timeFormat type must be "date" or "string"' });
  }
}

// ---------------------------------------------------------------------------
// dashboard
// ---------------------------------------------------------------------------

const PARAM_REF = /\{params\.([A-Za-z_][A-Za-z0-9_]*)\}/g;
const BIND_KEY = /^params\.([A-Za-z_][A-Za-z0-9_]*)$/;

function checkDashboard(spec: DashboardSpec, base: string, ctx: Ctx) {
  const columns = spec.grid?.columns ?? 12;
  const params = spec.params ?? {};
  const ids = new Set(spec.items.map((i) => i.id));
  const seen = new Set<string>();

  spec.items.forEach((item, i) => {
    const p = joinPath(base, "items", i);
    if (seen.has(item.id)) ctx.errors.push({ path: joinPath(p, "id"), message: `duplicate item id "${item.id}"` });
    seen.add(item.id);

    const end = (item.colStart ?? 1) - 1 + item.col;
    if (end > columns) {
      ctx.errors.push({ path: joinPath(p, "col"), message: `item spans to column ${end} but the grid has ${columns} columns` });
    }

    if (item.chart && item.src) ctx.errors.push({ path: p, message: 'set either "chart" or "src", not both' });
    else if (!item.chart && !item.src) ctx.errors.push({ path: p, message: 'item needs a "chart" or a "src"' });

    if (item.src) {
      for (const m of item.src.matchAll(PARAM_REF)) {
        if (!(m[1] in params)) {
          ctx.errors.push({ path: joinPath(p, "src"), message: `src uses {params.${m[1]}} but "${m[1]}" is not declared in params` });
        }
      }
    }
    if (item.chart) checkChart(item.chart, joinPath(p, "chart"), ctx);

    for (const [key, b] of Object.entries(item.bind ?? {})) {
      const bp = joinPath(p, "bind", key);
      const m = BIND_KEY.exec(key);
      if (!m) ctx.errors.push({ path: bp, message: 'bind keys must look like "params.<name>"' });
      else if (!(m[1] in params)) ctx.errors.push({ path: bp, message: `param "${m[1]}" is not declared in params` });
      if (!ids.has(b.from)) ctx.errors.push({ path: joinPath(bp, "from"), message: `unknown item "${b.from}"` });
      else if (b.from === item.id) ctx.errors.push({ path: joinPath(bp, "from"), message: "an item cannot bind to its own events" });
    }
  });
}

// ---------------------------------------------------------------------------

function checkChart(spec: ChartSpec, base: string, ctx: Ctx) {
  switch (spec.kind) {
    case "cartesian":
      return checkCartesian(spec, base, ctx);
    case "polar":
      return checkPolar(spec, base, ctx);
    case "hierarchy":
      return checkHierarchy(spec, base, ctx);
    case "flow":
      return checkFlow(spec, base, ctx);
    case "funnel":
      return checkFunnel(spec, base, ctx);
    case "table":
      return checkTable(spec, base, ctx);
    case "process":
      return checkProcess(spec, base, ctx);
    case "events":
      return checkEvents(spec, base, ctx);
  }
}

export function checkSpec(spec: AnySpec): { errors: Issue[]; warnings: Issue[] } {
  const ctx: Ctx = { errors: [], warnings: [] };
  if (spec.kind === "dashboard") checkDashboard(spec, "", ctx);
  else checkChart(spec, "", ctx);
  return ctx;
}
