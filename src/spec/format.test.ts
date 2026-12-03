import { describe, expect, it } from "vitest";
import { format, formatValue, toDate } from "./format";

describe("formatValue", () => {
  it.each([
    [1234.5, {}, "1,234.50"],
    [1234.5, { grouping: false }, "1234.50"],
    [0.32, { type: "percent" }, "0.32%"],
    [0.32, { type: "percent", basis: "fraction" }, "32.00%"],
    [0.32, { type: "percent", signed: true }, "+0.32%"],
    [-0.32, { type: "percent", signed: true }, "-0.32%"],
    [0, { type: "percent", signed: true }, "0.00%"],
    [-0.0001, { type: "percent" }, "0.00%"],
    [-0.0001, { type: "percent", signed: true }, "0.00%"],
    [0.0032, { type: "bps", basis: "fraction" }, "32 bps"],
    [0.32, { type: "bps" }, "32 bps"],
    [0.0032, { type: "bps", basis: "fraction", signed: true }, "+32 bps"],
    [287412, { type: "number", scale: 0.001, decimals: 0, suffix: "k" }, "287k"],
    [12.7, { type: "integer" }, "13"],
    [12.7, { type: "integer", decimals: 3 }, "13"],
    [1234.5, { type: "currency", currency: "USD" }, "$1,234.50"],
    [-1234.5, { type: "currency", currency: "EUR", decimals: 0 }, "-€1,235"],
    [1234.5, { type: "number", locale: "de-DE" }, "1.234,50"],
    [5, { prefix: "≈", suffix: "x", decimals: 0 }, "≈5x"],
  ] as const)("%s with %j → %s", (value, fmt, expected) => {
    expect(formatValue(value, fmt)).toBe(expected);
  });

  it("uses nullText for missing values", () => {
    expect(formatValue(null)).toBe("—");
    expect(formatValue(undefined)).toBe("—");
    expect(formatValue("")).toBe("—");
    expect(formatValue(Number.NaN)).toBe("—");
    expect(formatValue(null, { nullText: "n/a" })).toBe("n/a");
  });

  it("passes non-numeric strings through numeric formats", () => {
    expect(formatValue("Equity", { type: "percent" })).toBe("Equity");
  });

  it("parses numeric strings", () => {
    expect(formatValue("0.5", { type: "percent", basis: "fraction", decimals: 0 })).toBe("50%");
  });

  it("formats strings", () => {
    expect(formatValue(42, { type: "string", suffix: "!" })).toBe("42!");
  });
});

describe("dates", () => {
  it.each([
    ["2025-01-03", "yyyy-MM-dd", "2025-01-03"],
    ["2025-01-03", "d MMM", "3 Jan"],
    ["2025-01-03", "dd/MM/yy", "03/01/25"],
    ["2025-09", "MMM yy", "Sep 25"],
    ["2025-09", "MMMM yyyy", "September 2025"],
    ["2025-01-03", "EEE d", "Fri 3"],
    ["2025-01-03T14:05:09Z", "HH:mm:ss", "14:05:09"],
    ["2025-01-03", "'Q' M", "Q 1"],
  ])("%s as %s → %s", (value, dateFormat, expected) => {
    expect(formatValue(value, { type: "date", dateFormat })).toBe(expected);
  });

  it("does not shift date-only strings by timezone", () => {
    expect(toDate("2025-01-01")?.toISOString()).toBe("2025-01-01T00:00:00.000Z");
  });

  it("accepts epoch ms", () => {
    expect(formatValue(Date.UTC(2025, 5, 30), { type: "date" })).toBe("2025-06-30");
  });

  it("returns unparseable dates unchanged", () => {
    expect(formatValue("Q3", { type: "date" })).toBe("Q3");
  });

  it("localises month names", () => {
    expect(formatValue("2025-03-01", { type: "date", dateFormat: "MMMM", locale: "fr-FR" })).toBe("mars");
  });
});

describe("format", () => {
  it("returns a reusable formatter", () => {
    const f = format({ type: "percent", decimals: 1 });
    expect([1, 2.25].map(f)).toEqual(["1.0%", "2.3%"]);
  });
});
