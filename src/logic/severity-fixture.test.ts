import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { normalizeSeverity } from "./events";

const fx = JSON.parse(readFileSync(join(__dirname, "../../fixtures/severity.json"), "utf8")) as {
  cases: [unknown, string][];
  mapped: [unknown, Record<string, string>, string][];
};

describe("severity fixture (shared with Python)", () => {
  it.each(fx.cases)("%j → %s", (raw, level) => expect(normalizeSeverity(raw)).toBe(level));
  it.each(fx.mapped)("%j with %j → %s", (raw, map, level) => expect(normalizeSeverity(raw, map)).toBe(level));
});
