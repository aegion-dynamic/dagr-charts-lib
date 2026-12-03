/** @jsxRuntime automatic @jsxImportSource react */
"use client";

import { formatValue, type ValueFormat } from "../../logic/format";
import type { Row, WidgetProps } from "../contract";
import { toNum } from "../../logic/viz";

import { columnCurrency, optionNumber, optionString, WidgetBodyState } from "./shared";

/** Band tones map to the reserved status colours; the band label always ships with the value. */
type Tone = "good" | "warning" | "serious" | "critical" | "neutral";
interface Band {
  to: number;
  tone?: Tone;
  label?: string;
}

const TONE_VAR: Record<Tone, string> = {
  good: "var(--viz-status-good)",
  warning: "var(--viz-status-warning)",
  serious: "var(--viz-status-serious)",
  critical: "var(--viz-status-critical)",
  neutral: "var(--viz-total)",
};

const W = 240;
const H = 132;
const CX = W / 2;
const CY = 120;
const R = 100;
const STROKE = 22;

/** Point on the half circle for a share t ∈ [0, 1] (0 = left end, 1 = right end). */
function at(t: number, r = R): [number, number] {
  const a = Math.PI * (1 - t);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function arc(t0: number, t1: number): string {
  const [x0, y0] = at(t0);
  const [x1, y1] = at(t1);
  return `M ${x0} ${y0} A ${R} ${R} 0 0 1 ${x1} ${y1}`;
}

/** `{column}` placeholders → that column's value in the row (numbers rounded, thousands separated). */
export function fillCaption(template: string, row: Row | undefined): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_, key: string) => {
    const v = row?.[key];
    const n = toNum(v);
    return n !== null ? formatValue(n, "integer") : v == null ? "—" : String(v);
  });
}

/**
 * `gauge@1` — one score on a half-circle dial with coloured bands (a risk or
 * health score against fixed thresholds). `encoding.value` names the measure;
 * `options.min` / `options.max` set the scale (default 0–100);
 * `options.bands: [{ to, tone, label }]` split it, tones being the reserved
 * status colours (good | warning | serious | critical | neutral). The band
 * the value falls in gives the label under the number, so the reading never
 * relies on colour. `options.caption` is a line under the dial with
 * `{column}` placeholders filled from the same row (e.g.
 * `"{attention_count} of {project_count} projects need attention"`).
 */
export function GaugeWidget({ spec, data, minHeight }: WidgetProps) {
  const options = spec.options;
  const valueKey = spec.encoding?.value ?? "value";
  const format = optionString(options, "format") as ValueFormat | undefined;
  const currency = columnCurrency(data.columns, [valueKey], options);
  const min = optionNumber(options, "min") ?? 0;
  const max = optionNumber(options, "max") ?? 100;
  const bands = (Array.isArray(options?.bands) ? (options!.bands as Band[]) : []).filter((b) => typeof b?.to === "number").sort((a, b) => a.to - b.to);
  const caption = optionString(options, "caption");
  const row = data.rows.at(-1);
  const value = toNum(row?.[valueKey]);
  const span = max - min || 1;
  const t = value === null ? 0 : Math.min(1, Math.max(0, (value - min) / span));
  const band = value === null ? undefined : (bands.find((b) => value <= b.to) ?? bands.at(-1));
  const [nx, ny] = at(t, R);
  const formatted = formatValue(value, format ?? "integer", { currency });

  let from = 0;
  const segments = bands.map((b) => {
    const to = Math.min(1, Math.max(0, (b.to - min) / span));
    const seg = { from, to, tone: b.tone ?? "neutral" };
    from = to;
    return seg;
  });
  if (from < 1) segments.push({ from, to: 1, tone: "neutral" as Tone });

  return (
    <WidgetBodyState data={data} isEmpty={value === null} emptyText="No value for the current filters." minHeight={minHeight ?? 200}>
      <figure className="flex flex-col items-center gap-1" role="img" aria-label={`${formatted}${band?.label ? ` — ${band.label}` : ""} on a scale of ${min} to ${max}`}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-72" aria-hidden>
          <path d={arc(0, 1)} fill="none" stroke="var(--cds-layer-accent-01)" strokeWidth={STROKE} />
          {segments.map((s) =>
            s.to > s.from ? (
              <path
                key={`${s.from}-${s.to}`}
                d={arc(s.from + 0.004, s.to - 0.004)}
                fill="none"
                stroke={TONE_VAR[s.tone]}
                strokeWidth={STROKE}
                strokeOpacity={s.from >= t ? 0.25 : 1}
              />
            ) : null,
          )}
          <circle cx={nx} cy={ny} r={STROKE / 2 + 3} fill="var(--viz-surface)" stroke="var(--cds-text-primary)" strokeWidth={3} />
          <circle cx={nx} cy={ny} r={4} fill="var(--cds-text-primary)" />
          <text x={CX} y={CY - 18} textAnchor="middle" className="fill-cds-text-primary type-heading-06 font-semibold tabular-nums">
            {formatted}
          </text>
        </svg>
        {band?.label ? <figcaption className="type-body-compact-01 text-cds-text-secondary">{band.label}</figcaption> : null}
        {caption ? <p className="type-label-01 text-cds-text-primary underline decoration-cds-border-strong-01 underline-offset-2">{fillCaption(caption, row)}</p> : null}
      </figure>
    </WidgetBodyState>
  );
}
