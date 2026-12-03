import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { buildJsonSchema } from "./json-schema";

const schemaPath = join(__dirname, "../../schema/dagr-chart-spec.schema.json");
const examplesDir = join(__dirname, "../../examples/charts");

describe("spec/dagr-chart-spec.schema.json", () => {
  const committed = JSON.parse(readFileSync(schemaPath, "utf8"));

  it("is up to date with schema.ts (run `npm run schema` to regenerate)", () => {
    expect(committed).toEqual(buildJsonSchema());
  });

  const ajv = new Ajv2020({ strict: false, allErrors: true });
  const validate = ajv.compile(committed);

  it.each(readdirSync(examplesDir).filter((f) => f.endsWith(".json")))("accepts examples/charts/%s", (file) => {
    const ok = validate(JSON.parse(readFileSync(join(examplesDir, file), "utf8")));
    expect(validate.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it("rejects unknown marks and missing versions", () => {
    const base = {
      version: "1.0.0",
      kind: "cartesian",
      data: [],
      axes: [{ id: "x", position: "bottom", scale: "band", dataKey: "m" }],
      series: [{ mark: "bar", dataKey: "a" }],
    };
    expect(validate(base)).toBe(true);
    expect(validate({ ...base, series: [{ mark: "pie", dataKey: "a" }] })).toBe(false);
    const noVersion: Record<string, unknown> = { ...base };
    delete noVersion.version;
    expect(validate(noVersion)).toBe(false);
  });
});
