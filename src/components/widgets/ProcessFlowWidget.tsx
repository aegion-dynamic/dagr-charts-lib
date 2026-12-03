/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CircleAlert, CircleCheck, CircleX } from "lucide-react";

import { HoverCard, HoverCardContent, HoverCardTrigger } from "../../ui/hover-card";
import { formatValue } from "../../logic/format";
import {
  binItems,
  defaultTransitions,
  layoutFlow,
  parseStages,
  parseTransitions,
  type FlowBin,
  type StageTone,
} from "../../logic/flow";
import type { WidgetProps } from "../contract";
import { cn } from "../../ui/cn";

import { optionNumber, RowsTable, slotColor, useTableView, WidgetBodyState } from "./shared";

const TONE_COLOR: Record<StageTone, string> = {
  neutral: slotColor(0),
  good: "var(--viz-status-good)",
  warning: "var(--viz-status-warning)",
  critical: "var(--viz-status-critical)",
};
const TONE_ICON = { good: CircleCheck, warning: CircleAlert, critical: CircleX } as const;

const NODE_H = 76;
const GAP_X = 48;
const GAP_Y = 16;
const MIN_NODE_W = 116;
const MAX_NODE_W = 184;

/**
 * `chart.flow@1` — a process flow drawn as a state machine, with the number of
 * items sitting in each stage. Feed it a plain list of items (one row per
 * article / order / ticket) with the stage each is in: `encoding.category`
 * names the stage column, `encoding.label` the item's name and the optional
 * `encoding.detail` a second line (owner, age…). Each row lands in its
 * stage's bin; hovering (or focusing) a stage lists the items in it.
 *
 * `options.stages: [name | { name, label?, column?, tone? }]` fixes the stages
 * and their order (stages nobody is in show 0); `column` stacks parallel
 * states (Approved / Rejected) in one column and `tone: good | warning |
 * critical` marks terminal states. Without it the stages are taken in order
 * of first appearance. `options.transitions: [{ from, to, label? }]` draws the
 * arrows — forward, skip (arc over) and back (rework, arc under); the default
 * chains each column to the next. `options.maxItems` caps the hover list
 * (default 25).
 *
 * Select: clicking a stage emits `select` with `encoding.category`.
 */
export function ProcessFlowWidget({ spec, data, emit, selection, minHeight }: WidgetProps) {
  const options = spec.options;
  const enc = spec.encoding ?? {};
  const stageCol = enc.category ?? enc.x;
  const labelCol = enc.label ?? data.columns.find((c) => c.role === "id")?.name;
  const detailCol = enc.detail;
  const maxItems = optionNumber(options, "maxItems") ?? 25;
  const selectable = (spec.interactions ?? []).some((i) => i.event === "select" || i.event === "click");
  const selected = selection["encoding.category"];
  const { tableView, toggle } = useTableView();
  const stagesKey = JSON.stringify(options?.stages ?? null);
  const transitionsKey = JSON.stringify(options?.transitions ?? null);

  const { bins, unmapped, total } = useMemo(
    () => (stageCol ? binItems(data.rows, stageCol, labelCol, detailCol, parseStages(options?.stages)) : { bins: [], unmapped: [], total: 0 }),
    [data.rows, stageCol, labelCol, detailCol, stagesKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const transitions = useMemo(
    () => parseTransitions(options?.transitions, bins) ?? defaultTransitions(bins),
    [bins, transitionsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Nodes stretch to fill the slot, within limits; past the minimum the flow scrolls sideways.
  const frame = useRef<HTMLDivElement>(null);
  const [frameW, setFrameW] = useState(0);
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFrameW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tableView]);
  const columns = new Set(bins.map((b) => b.column)).size || 1;
  const nodeW = Math.round(Math.min(MAX_NODE_W, Math.max(MIN_NODE_W, (frameW - 8 - (columns - 1) * GAP_X) / columns)));
  const layout = useMemo(() => layoutFlow(bins, transitions, { nodeW, nodeH: NODE_H, gapX: GAP_X, gapY: GAP_Y }), [bins, transitions, nodeW]);
  const markerId = useId().replace(/:/g, "");

  if (!stageCol) {
    return <p className="type-body-compact-01 text-cds-text-error">This chart needs encoding.category (the stage column).</p>;
  }

  const select = (b: FlowBin) => emit("select", { "encoding.category": b.name });

  return (
    <WidgetBodyState data={data} isEmpty={bins.length === 0} minHeight={minHeight}>
      {toggle}
      {tableView ? (
        <RowsTable
          columns={["stage", "count", "items"]}
          cells={{ stage: { label: "stage" }, count: { label: "items", format: "integer" }, items: { label: labelCol ?? "item" } }}
          rows={[...bins, ...unmapped.map((u) => ({ label: `${u.stage} (not on the flow)`, items: u.items }))].map((b) => ({
            stage: b.label,
            count: b.items.length,
            items: b.items.map((i) => i.label).join(", "),
          }))}
          className="pt-8"
          caption={spec.title}
        />
      ) : (
        <div ref={frame} className="pr-8">
          <div className="overflow-x-auto pb-1">
            <div className="relative mx-auto" style={{ width: layout.width, height: layout.height }} role="list" aria-label={spec.title ?? "Process flow"}>
              <svg width={layout.width} height={layout.height} className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
                <defs>
                  <marker id={markerId} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M0,0.5 L7.5,4 L0,7.5 z" fill="var(--viz-axis)" />
                  </marker>
                </defs>
                {layout.edges.map((e) => {
                  const muted = selected != null && String(selected) !== e.from && String(selected) !== e.to;
                  return (
                    <g key={`${e.from}->${e.to}`} opacity={muted ? 0.35 : 1}>
                      <path
                        d={e.d}
                        fill="none"
                        stroke="var(--viz-axis)"
                        strokeWidth={1.25}
                        strokeDasharray={e.kind === "back" ? "4 3" : undefined}
                        markerEnd={`url(#${markerId})`}
                      />
                      {e.label ? (
                        <text x={e.lx} y={e.ly} textAnchor="middle" className="fill-cds-text-secondary" style={{ fontSize: 11 }}>
                          {e.label}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
              {bins.map((b) => {
                const box = layout.nodes.get(b.name)!;
                return (
                  <StageNode
                    key={b.name}
                    bin={b}
                    total={total}
                    box={box}
                    maxItems={maxItems}
                    selected={selected != null && String(selected) === b.name}
                    muted={selected != null && String(selected) !== b.name}
                    onSelect={selectable ? () => select(b) : undefined}
                  />
                );
              })}
            </div>
          </div>
          <p className="pt-2 type-helper-text-01 text-cds-text-helper">
            {formatValue(total, "integer")} items across {bins.length} stages. Hover a stage to see its items.
            {selectable ? (selected != null ? " Click the selected stage again to clear." : " Click a stage to filter the dashboard.") : ""}
          </p>
          {unmapped.length ? (
            <p className="pt-1 type-helper-text-01 text-cds-text-helper">
              {formatValue(unmapped.reduce((n, u) => n + u.items.length, 0), "integer")} items are in stages not on this flow:{" "}
              {unmapped.map((u) => `${u.stage} (${u.items.length})`).join(", ")}.
            </p>
          ) : null}
        </div>
      )}
    </WidgetBodyState>
  );
}

interface StageNodeProps {
  bin: FlowBin;
  total: number;
  box: { x: number; y: number; w: number; h: number };
  maxItems: number;
  selected: boolean;
  muted: boolean;
  onSelect?: () => void;
}

function StageNode({ bin, total, box, maxItems, selected, muted, onSelect }: StageNodeProps) {
  const count = bin.items.length;
  const share = total ? count / total : 0;
  const Icon = bin.tone === "neutral" ? null : TONE_ICON[bin.tone];
  const shown = bin.items.slice(0, maxItems);
  return (
    <HoverCard openDelay={120} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          role="listitem"
          aria-label={`${bin.label}: ${count} item${count === 1 ? "" : "s"}`}
          aria-pressed={onSelect ? selected : undefined}
          onClick={onSelect}
          className={cn(
            "absolute flex flex-col justify-between overflow-hidden border bg-cds-layer-01 px-3 pb-2 pt-2.5 text-left outline-none transition-opacity",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cds-focus",
            selected ? "border-cds-border-interactive" : "border-cds-border-subtle-01 hover:border-cds-border-strong-01",
            onSelect ? "cursor-pointer" : "cursor-default",
          )}
          style={{ left: box.x, top: box.y, width: box.w, height: box.h, opacity: muted ? 0.45 : 1 }}
        >
          <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: TONE_COLOR[bin.tone], opacity: count ? 1 : 0.4 }} />
          <span className="flex min-w-0 items-center gap-1.5">
            {Icon ? <Icon className="size-3.5 shrink-0" style={{ color: TONE_COLOR[bin.tone] }} aria-hidden /> : null}
            <span className="truncate type-label-01 text-cds-text-secondary" title={bin.label}>
              {bin.label}
            </span>
          </span>
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("type-heading-04 tabular-nums", count ? "text-cds-text-primary" : "text-cds-text-disabled")}>{formatValue(count, "integer")}</span>
            <span className="type-label-01 tabular-nums text-cds-text-helper">{total ? formatValue(share, "percent", { digits: 0 }) : ""}</span>
          </span>
        </button>
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-72 p-0">
        <div className="flex items-baseline justify-between gap-3 border-b border-cds-border-subtle-01 px-3 py-2">
          <span className="truncate type-heading-compact-01">{bin.label}</span>
          <span className="shrink-0 type-label-01 tabular-nums text-cds-text-secondary">
            {formatValue(count, "integer")} item{count === 1 ? "" : "s"}
          </span>
        </div>
        {count === 0 ? (
          <p className="px-3 py-3 type-body-compact-01 text-cds-text-secondary">No items in this stage.</p>
        ) : (
          <ul className="max-h-64 overflow-y-auto py-1">
            {shown.map((it, i) => (
              <li key={`${it.label}-${i}`} className="px-3 py-1">
                <p className="truncate type-body-compact-01 text-cds-text-primary" title={it.label}>
                  {it.label}
                </p>
                {it.detail ? <p className="truncate type-helper-text-01 text-cds-text-helper">{it.detail}</p> : null}
              </li>
            ))}
            {count > shown.length ? (
              <li className="px-3 py-1 type-helper-text-01 text-cds-text-helper">+{formatValue(count - shown.length, "integer")} more</li>
            ) : null}
          </ul>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
