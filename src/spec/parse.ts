/**
 * The only entry point from untrusted JSON into the library (library.md §9, §11).
 *
 * - Structural errors and unknown enum values (kind, mark, scale, format type…)
 *   are errors.
 * - Unknown fields are warnings and are dropped from the result.
 * - Cross-field rules from validate.ts run once the structure is valid.
 */
import type { z } from "zod";
import { DagrDocumentSchema } from "./schema";
import type { DagrSpec } from "./types";
import { checkSpec, joinPath, type Issue } from "./validate";

export type { Issue } from "./validate";

export type ValidationResult =
  | { ok: true; spec: DagrSpec; warnings: Issue[] }
  | { ok: false; errors: Issue[]; warnings: Issue[] };

export class DagrSpecError extends Error {
  readonly issues: Issue[];
  /** Path of the first issue, e.g. "series[2].mark" ("" is the root). */
  readonly path: string;

  constructor(issues: Issue[]) {
    super(
      `Invalid dagr-chart-spec:\n` + issues.map((i) => `  ${i.path || "(root)"}: ${i.message}`).join("\n"),
    );
    this.name = "DagrSpecError";
    this.issues = issues;
    this.path = issues[0]?.path ?? "";
  }
}

export function validateSpec(input: unknown): ValidationResult {
  const res = DagrDocumentSchema.safeParse(input);
  if (!res.success) return { ok: false, errors: toIssues(res.error.issues), warnings: [] };

  const warnings: Issue[] = [];
  collectUnknownKeys(input, res.data, "", warnings);

  const semantic = checkSpec(res.data);
  warnings.push(...semantic.warnings);
  if (semantic.errors.length) return { ok: false, errors: semantic.errors, warnings };
  return { ok: true, spec: res.data, warnings };
}

/** Parse or throw `DagrSpecError`. Warnings go to `onWarning` (default: ignored). */
export function parseSpec(input: unknown, opts: { onWarning?: (w: Issue) => void } = {}): DagrSpec {
  const res = validateSpec(input);
  res.warnings.forEach((w) => opts.onWarning?.(w));
  if (!res.ok) throw new DagrSpecError(res.errors);
  return res.spec;
}

// ---------------------------------------------------------------------------
// Zod issue → Issue
// ---------------------------------------------------------------------------

type ZodIssue = z.core.$ZodIssue;

function pathOf(parts: readonly PropertyKey[]): string {
  return joinPath("", ...parts.map((p) => (typeof p === "number" ? p : String(p))));
}

function depth(issues: readonly ZodIssue[]): number {
  return Math.max(...issues.map((i) => i.path.length));
}

/**
 * Pick the union branch that got furthest (deepest issue path), breaking ties by
 * fewest issues. Returns null when it's still ambiguous, so the union's own
 * message ("expected one of …") is used instead.
 */
function bestBranch(branches: readonly (readonly ZodIssue[])[]): readonly ZodIssue[] | null {
  const scored = branches
    .filter((b) => b.length > 0)
    .map((b) => ({ b, d: depth(b), n: b.length }))
    .sort((a, z) => z.d - a.d || a.n - z.n);
  if (scored.length === 0) return null;
  if (scored.length > 1 && scored[0].d === scored[1].d && scored[0].n === scored[1].n) return null;
  if (scored[0].d === 0) return null;
  return scored[0].b;
}

function messageFor(issue: ZodIssue, path: readonly PropertyKey[]): string {
  if (issue.code === "invalid_type" && / received undefined$/.test(issue.message)) {
    const key = path[path.length - 1];
    return typeof key === "string" ? `required field "${key}" is missing` : issue.message;
  }
  if (issue.code === "unrecognized_keys") {
    return `unexpected ${issue.keys.length > 1 ? "fields" : "field"} ${issue.keys.map((k) => `"${k}"`).join(", ")}`;
  }
  return issue.message;
}

function toIssues(issues: readonly ZodIssue[], prefix: readonly PropertyKey[] = []): Issue[] {
  const out: Issue[] = [];
  for (const issue of issues) {
    const path = [...prefix, ...issue.path];
    if (issue.code === "invalid_union" && issue.errors.length > 0) {
      const best = bestBranch(issue.errors);
      if (best) {
        out.push(...toIssues(best, path));
        continue;
      }
    }
    out.push({ path: pathOf(path), message: messageFor(issue, path) });
  }
  const seen = new Set<string>();
  return out.filter((i) => {
    const k = `${i.path}\u0000${i.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Unknown-field warnings: anything in the input that the schema stripped.
// ---------------------------------------------------------------------------

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function collectUnknownKeys(input: unknown, output: unknown, path: string, out: Issue[]) {
  if (Array.isArray(input) && Array.isArray(output)) {
    input.forEach((v, i) => collectUnknownKeys(v, output[i], joinPath(path, i), out));
    return;
  }
  if (isPlainObject(input) && isPlainObject(output)) {
    for (const key of Object.keys(input)) {
      const p = joinPath(path, key);
      if (!(key in output)) out.push({ path: p, message: `unknown field "${key}" ignored` });
      else collectUnknownKeys(input[key], output[key], p, out);
    }
  }
}
