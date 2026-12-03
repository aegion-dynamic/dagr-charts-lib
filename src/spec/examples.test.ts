import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateSpec } from "./parse";

const dir = join(__dirname, "../../examples/charts");
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

describe("examples/charts", () => {
  it("has examples", () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  it.each(files)("%s is valid with no warnings", (file) => {
    const json = JSON.parse(readFileSync(join(dir, file), "utf8"));
    const res = validateSpec(json);
    expect(res.ok ? [] : res.errors).toEqual([]);
    expect(res.warnings).toEqual([]);
  });
});
