/** Regenerates schema/*.json from the Zod schemas. `--check` fails instead of writing when a file is stale. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildJsonSchema } from "../src/spec/json-schema";
import { buildCatalogueJsonSchema } from "../src/widgets/catalogue-schema";

const check = process.argv.includes("--check");
const outputs: Array<[string, unknown]> = [
  ["dagr-chart-spec.schema.json", buildJsonSchema()],
  ["widget-catalogue.schema.json", buildCatalogueJsonSchema()],
];
let stale = 0;
for (const [name, schema] of outputs) {
  const path = join(__dirname, "../schema", name);
  const text = JSON.stringify(schema, null, 2) + "\n";
  let current = "";
  try {
    current = readFileSync(path, "utf8");
  } catch {}
  if (current === text) continue;
  if (check) {
    console.error(`stale: schema/${name} (run npm run schema)`);
    stale++;
  } else {
    writeFileSync(path, text);
    console.log(`wrote schema/${name}`);
  }
}
if (stale) process.exit(1);
