import { describe, expect, it } from "vitest";

import {
  axisTickFormatter,
  categoryTickFormatter,
  formatDateRange,
  formatDelta,
  formatValue,
  localToday,
  resolveDatePreset,
  toCsv,
} from "./format";

describe("formatValue", () => {
  it("formats currency, compact and full", () => {
    expect(formatValue(412000, "currency")).toBe("$412,000");
    expect(formatValue(4_875_000, "currency", { compact: true })).toBe("$4.9M");
    expect(formatValue(12.5, "currency")).toBe("$12.50");
  });

  it("formats fractions as percents with a real minus sign", () => {
    expect(formatValue(0.0068, "percent")).toBe("0.68%");
    expect(formatValue(-0.0026, "percent")).toBe("−0.26%");
    expect(formatValue(0.05, "percent", { digits: 1, signed: true })).toBe("+5.0%");
  });

  it("handles integers, plain numbers, numeric strings and empties", () => {
    expect(formatValue(12000, "integer")).toBe("12,000");
    expect(formatValue(12900, "number", { compact: true })).toBe("12.9K");
    expect(formatValue("2714400", "currency", { compact: true })).toBe("$2.7M");
    expect(formatValue(null)).toBe("—");
    expect(formatValue("equities")).toBe("equities");
  });

  it("formats ISO dates without a timezone shift", () => {
    expect(formatValue("2026-11-07", "date")).toBe("Nov 7, 2026");
  });
});

describe("currency and compact decimals", () => {
  it("formats a currency from the column unit (OMR) and never throws on compact decimals", () => {
    expect(formatValue(37_800_000, "currency", { currency: "OMR", compact: true })).toMatch(/OMR\s?37\.8M/);
    expect(formatValue(1.375, "currency", { currency: "OMR" })).toMatch(/OMR\s?1\.38/);
    expect(formatValue(-0.0123, "decimal", { compact: true, signed: true })).toBe("−0");
    expect(formatDelta(0.41, 0.45, "absolute", "decimal")?.text).toBe("−0");
    expect(formatDelta(110_000, 100_000, "absolute", "currency", "OMR")?.text).toMatch(/\+OMR\s?10K/);
  });
});

describe("axis formatters", () => {
  it("goes compact once the axis reaches 10,000", () => {
    expect(axisTickFormatter("currency", 500_000)(250_000)).toBe("$250K");
    expect(axisTickFormatter("number", 2_000)(1_000)).toBe("1,000");
    expect(axisTickFormatter("percent", 0.05)(0.02)).toBe("2.0%");
  });

  it("shortens ISO dates on category axes", () => {
    expect(categoryTickFormatter("2026-11-07")).toBe("Nov 7");
    expect(categoryTickFormatter("AAPL")).toBe("AAPL");
  });
});

describe("formatDelta", () => {
  it("reports relative and absolute change", () => {
    const d = formatDelta(110, 100, "both", "currency");
    expect(d?.direction).toBe("up");
    expect(d?.relative).toBeCloseTo(0.1);
    expect(d?.text).toBe("+$10 (+10.0%)");
    expect(formatDelta(90, 100)?.text).toBe("−10.0%");
  });

  it("returns null for missing values and dashes a zero base", () => {
    expect(formatDelta(null, 100)).toBeNull();
    expect(formatDelta(5, 0)?.text).toBe("—");
  });
});

describe("date presets", () => {
  const today = new Date(Date.UTC(2026, 10, 8)); // Nov 8, 2026

  it("resolves inclusive ranges ending today", () => {
    expect(resolveDatePreset("last7d", today)).toEqual({ start: "2026-11-02", end: "2026-11-08" });
    expect(resolveDatePreset("last30d", today)).toEqual({ start: "2026-10-10", end: "2026-11-08" });
    expect(resolveDatePreset("mtd", today)).toEqual({ start: "2026-11-01", end: "2026-11-08" });
    expect(resolveDatePreset("qtd", today)).toEqual({ start: "2026-10-01", end: "2026-11-08" });
    expect(resolveDatePreset("ytd", today)).toEqual({ start: "2026-01-01", end: "2026-11-08" });
  });

  it("defaults to the viewer's local calendar day", () => {
    const lateLocal = new Date(2026, 10, 8, 2, 30); // 02:30 local on Nov 8, whatever the zone
    expect(resolveDatePreset("last7d", localToday(lateLocal)).end).toBe("2026-11-08");
  });

  it("formats a range compactly", () => {
    expect(formatDateRange("2026-10-10", "2026-11-08")).toBe("Oct 10 – Nov 8, 2026");
    expect(formatDateRange("2025-12-01", "2026-01-05")).toBe("Dec 1, 2025 – Jan 5, 2026");
  });
});

describe("toCsv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(toCsv(["a", "b"], [{ a: "x,y", b: 'say "hi"' }, { a: 1, b: null }])).toBe('a,b\n"x,y","say ""hi"""\n1,');
  });
});
