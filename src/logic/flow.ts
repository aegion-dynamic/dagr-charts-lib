/**
 * Pure helpers for `chart.flow@1` (process flow / state machine): bin a list
 * of items into their stages, and lay the stages and transitions out on a
 * grid. Kept free of React so they are unit-tested on their own.
 */
import type { Row } from "./types";

export type StageTone = "neutral" | "good" | "warning" | "critical";

export interface StageDef {
  name: string;
  label: string;
  /** Column on the flow (0-based, left to right); stages sharing one stack. */
  column: number;
  tone: StageTone;
}

export interface TransitionDef {
  from: string;
  to: string;
  label?: string;
}

export interface FlowItem {
  label: string;
  detail?: string;
  row: Row;
}

export interface FlowBin extends StageDef {
  items: FlowItem[];
}

export interface FlowBins {
  bins: FlowBin[];
  /** Items whose stage is not one of the declared stages, grouped by that stage. */
  unmapped: { stage: string; items: FlowItem[] }[];
  total: number;
}

const TONES = new Set<StageTone>(["neutral", "good", "warning", "critical"]);

/** `options.stages`: names, or `{ name, label?, column?, tone? }`. Returns null when absent or malformed. */
export function parseStages(raw: unknown): StageDef[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const out: StageDef[] = [];
  let col = -1;
  for (const s of raw) {
    if (typeof s === "string" || typeof s === "number") {
      col += 1;
      out.push({ name: String(s), label: String(s), column: col, tone: "neutral" });
    } else if (s && typeof s === "object" && (typeof (s as { name?: unknown }).name === "string" || typeof (s as { name?: unknown }).name === "number")) {
      const o = s as { name: string | number; label?: unknown; column?: unknown; tone?: unknown };
      // An explicit column places the stage; otherwise it follows the previous stage.
      col = typeof o.column === "number" && Number.isInteger(o.column) && o.column >= 0 ? o.column : col + 1;
      out.push({
        name: String(o.name),
        label: typeof o.label === "string" ? o.label : String(o.name),
        column: col,
        tone: TONES.has(o.tone as StageTone) ? (o.tone as StageTone) : "neutral",
      });
    } else {
      return null;
    }
  }
  // Duplicate names would make two bins fight over the same items.
  return new Set(out.map((s) => s.name)).size === out.length ? out : null;
}

/** `options.transitions`: `[{ from, to, label? }]`. Null when absent; entries naming unknown stages are dropped. */
export function parseTransitions(raw: unknown, stages: StageDef[]): TransitionDef[] | null {
  if (!Array.isArray(raw)) return null;
  const names = new Set(stages.map((s) => s.name));
  return raw
    .filter((t): t is { from: unknown; to: unknown; label?: unknown } => Boolean(t) && typeof t === "object")
    .map((t) => ({ from: String(t.from), to: String(t.to), label: typeof t.label === "string" ? t.label : undefined }))
    .filter((t) => names.has(t.from) && names.has(t.to) && t.from !== t.to);
}

/** Default transitions: each column's stages lead to every stage of the next occupied column. */
export function defaultTransitions(stages: StageDef[]): TransitionDef[] {
  const cols = [...new Set(stages.map((s) => s.column))].sort((a, b) => a - b);
  const out: TransitionDef[] = [];
  for (let i = 0; i < cols.length - 1; i++) {
    const from = stages.filter((s) => s.column === cols[i]);
    const to = stages.filter((s) => s.column === cols[i + 1]);
    from.forEach((f) => to.forEach((t) => out.push({ from: f.name, to: t.name })));
  }
  return out;
}

/**
 * Puts each row in the bin of its stage. Declared stages keep their order and
 * show up empty when no row is in them; without declared stages the bins are
 * the stages in order of first appearance, laid out in one row.
 */
export function binItems(rows: Row[], stageCol: string, labelCol: string | undefined, detailCol: string | undefined, declared: StageDef[] | null): FlowBins {
  const toItem = (r: Row, i: number): FlowItem => ({
    label: labelCol && r[labelCol] != null && r[labelCol] !== "" ? String(r[labelCol]) : `Item ${i + 1}`,
    detail: detailCol && r[detailCol] != null && r[detailCol] !== "" ? String(r[detailCol]) : undefined,
    row: r,
  });
  const stages: StageDef[] = declared ? declared.map((s) => ({ ...s })) : [];
  const byName = new Map<string, FlowItem[]>(stages.map((s) => [s.name, []]));
  const unmapped = new Map<string, FlowItem[]>();
  rows.forEach((r, i) => {
    const stage = r[stageCol] == null || r[stageCol] === "" ? "—" : String(r[stageCol]);
    const item = toItem(r, i);
    if (byName.has(stage)) byName.get(stage)!.push(item);
    else if (!declared) {
      stages.push({ name: stage, label: stage, column: stages.length, tone: "neutral" });
      byName.set(stage, [item]);
    } else {
      unmapped.set(stage, [...(unmapped.get(stage) ?? []), item]);
    }
  });
  return {
    bins: stages.map((s) => ({ ...s, items: byName.get(s.name) ?? [] })),
    unmapped: [...unmapped.entries()].map(([stage, items]) => ({ stage, items })),
    total: rows.length,
  };
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

export interface FlowGeometry {
  nodeW: number;
  nodeH: number;
  gapX: number;
  gapY: number;
}

export interface NodeBox {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgePath {
  from: string;
  to: string;
  label?: string;
  d: string;
  /** Where the label sits. */
  lx: number;
  ly: number;
  kind: "forward" | "skip" | "back";
}

export interface FlowLayout {
  nodes: Map<string, NodeBox>;
  edges: EdgePath[];
  width: number;
  height: number;
}

const LANE = 14;

/**
 * Stages sit on a grid: `column` across, stacking order down. Transitions to the
 * next column are S-curves between facing sides; transitions that jump columns
 * arc over the top, and transitions back (rework, re-open) arc underneath, each
 * further arc one lane further out so they never overlap.
 */
export function layoutFlow(stages: StageDef[], transitions: TransitionDef[], g: FlowGeometry): FlowLayout {
  const cols = [...new Set(stages.map((s) => s.column))].sort((a, b) => a - b);
  const colIndex = new Map(cols.map((c, i) => [c, i]));
  const rowsPerCol = new Map<number, number>();
  const place = stages.map((s) => {
    const row = rowsPerCol.get(s.column) ?? 0;
    rowsPerCol.set(s.column, row + 1);
    return { s, ci: colIndex.get(s.column)!, row };
  });
  const maxRows = Math.max(1, ...rowsPerCol.values());

  const kindOf = (t: TransitionDef) => {
    const a = place.find((p) => p.s.name === t.from)!;
    const b = place.find((p) => p.s.name === t.to)!;
    if (b.ci === a.ci + 1) return "forward" as const;
    return b.ci > a.ci ? ("skip" as const) : ("back" as const);
  };
  const skips = transitions.filter((t) => kindOf(t) === "skip").length;
  const backs = transitions.filter((t) => kindOf(t) === "back").length;
  const padTop = skips ? 12 + skips * LANE : 4;
  const padBottom = backs ? 12 + backs * LANE : 4;

  // Columns with fewer stages are centred vertically against the tallest one.
  const gridH = maxRows * g.nodeH + (maxRows - 1) * g.gapY;
  const nodes = new Map<string, NodeBox>();
  place.forEach(({ s, ci, row }) => {
    const n = rowsPerCol.get(s.column)!;
    const colH = n * g.nodeH + (n - 1) * g.gapY;
    nodes.set(s.name, {
      name: s.name,
      x: ci * (g.nodeW + g.gapX),
      y: padTop + (gridH - colH) / 2 + row * (g.nodeH + g.gapY),
      w: g.nodeW,
      h: g.nodeH,
    });
  });
  const width = cols.length * g.nodeW + Math.max(0, cols.length - 1) * g.gapX;
  const height = padTop + gridH + padBottom;
  const top = padTop;
  const bottom = padTop + gridH;

  let skipLane = 0;
  let backLane = 0;
  const edges: EdgePath[] = transitions.map((t) => {
    const a = nodes.get(t.from)!;
    const b = nodes.get(t.to)!;
    const kind = kindOf(t);
    if (kind === "forward") {
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x - 2;
      const y2 = b.y + b.h / 2;
      const mx = (x1 + x2) / 2;
      return { ...t, kind, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, lx: mx, ly: (y1 + y2) / 2 - 6 };
    }
    // Arcs leave from the side of the node facing their lane, offset so in/out arrows don't share a point.
    const up = kind === "skip";
    const lane = up ? skipLane++ : backLane++;
    const peak = up ? top - 10 - lane * LANE : bottom + 10 + lane * LANE;
    const x1 = a.x + a.w / 2 + (up ? 12 : -12);
    const x2 = b.x + b.w / 2 + (up ? -12 : 12);
    const y1 = up ? a.y : a.y + a.h;
    const y2 = up ? b.y - 2 : b.y + b.h + 2;
    // A cubic's midpoint is ¼ ends + ¾ controls, so these controls put the apex on the lane.
    const cy = (peak - (y1 + y2) / 8) / 0.75;
    return {
      ...t,
      kind,
      d: `M${x1},${y1} C${x1},${cy} ${x2},${cy} ${x2},${y2}`,
      lx: (x1 + x2) / 2,
      ly: up ? peak - 4 : peak + 11,
    };
  });

  return { nodes, edges, width, height };
}
