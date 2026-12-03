/**
 * Copies the files the Python package ships into python/dagr_charts_lib/data (a wheel can't
 * reach outside its folder). `--check` fails when a copy is stale.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..");
const files: Array<[string, string]> = [
  ["src/widgets/catalogue.json", "catalogue.json"],
  ["src/styles/tokens.json", "tokens.json"],
  ["schema/dagr-chart-spec.schema.json", "dagr-chart-spec.schema.json"],
  ["schema/widget-catalogue.schema.json", "widget-catalogue.schema.json"],
  ["fixtures/severity.json", "severity.json"],
];
let stale = 0;
for (const [from, to] of files) {
  const text = readFileSync(join(root, from), "utf8");
  const dest = join(root, "python/dagr_charts_lib/data", to);
  let current = "";
  try {
    current = readFileSync(dest, "utf8");
  } catch {}
  if (current === text) continue;
  if (process.argv.includes("--check")) {
    console.error(`stale: python/dagr_charts_lib/data/${to} (run npm run python-data)`);
    stale++;
  } else {
    writeFileSync(dest, text);
    console.log(`wrote python/dagr_charts_lib/data/${to}`);
  }
}
if (stale) process.exit(1);
