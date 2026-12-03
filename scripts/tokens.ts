/**
 * Regenerates src/styles/tokens.json (the --viz-* chart palette, light and dark) from theme.css,
 * for users without CSS (matplotlib, Python). `--check` fails when the file is stale.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(__dirname, "../src/styles/theme.css"), "utf8");

function block(selectorStart: string): Record<string, string> {
  const i = css.indexOf(selectorStart);
  if (i < 0) throw new Error(`no block ${selectorStart}`);
  const body = css.slice(css.indexOf("{", i) + 1, css.indexOf("\n}", i));
  const out: Record<string, string> = {};
  for (const m of body.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/--viz-([a-z0-9-]+):\s*([^;]+);/g)) {
    if (!m[2].startsWith("var(")) out[m[1]] = m[2].trim();
  }
  return out;
}

const light = block("\n.dash-viz {");
const dark = { ...light, ...block("\n.dark .dash-viz,") };
const tokens = {
  $comment: "Generated from src/styles/theme.css by scripts/tokens.ts. Categorical slots 1-8 in fixed order; never cycle.",
  light,
  dark,
};
const path = join(__dirname, "../src/styles/tokens.json");
const text = JSON.stringify(tokens, null, 2) + "\n";
let current = "";
try {
  current = readFileSync(path, "utf8");
} catch {}
if (process.argv.includes("--check")) {
  if (current !== text) {
    console.error("stale: src/styles/tokens.json (run npm run tokens)");
    process.exit(1);
  }
} else if (current !== text) {
  writeFileSync(path, text);
  console.log("wrote src/styles/tokens.json");
}
