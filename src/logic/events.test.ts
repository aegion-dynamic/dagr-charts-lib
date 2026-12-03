import { describe, expect, it } from "vitest";

import { formatEventTime, normalizeSeverity, toEpoch } from "./events";

describe("normalizeSeverity", () => {
  it.each([
    ["FATAL", "critical"],
    ["Error", "error"],
    ["ERR", "error"],
    ["warn", "warning"],
    ["Sev 2", "error"],
    ["high", "error"],
    ["Low", "info"],
    ["NOTICE", "info"],
    ["trace", "debug"],
    [3, "error"],
    ["7", "debug"],
    ["0", "critical"],
    ["something else", "info"],
    [null, "info"],
  ])("%s → %s", (raw, level) => {
    expect(normalizeSeverity(raw)).toBe(level);
  });
  it("lets a map override the reading", () => {
    expect(normalizeSeverity("P0", { p0: "critical" })).toBe("critical");
    expect(normalizeSeverity("High", { HIGH: "warning" })).toBe("warning");
  });
});

describe("event time", () => {
  it("reads ISO, space-separated, epoch seconds and ms the same", () => {
    const t = Date.UTC(2026, 11, 3, 14, 22, 5);
    expect(toEpoch("2026-12-03T14:22:05Z")).toBe(t);
    expect(toEpoch("2026-12-03 14:22:05")).toBe(t);
    expect(toEpoch(t / 1000)).toBe(t);
    expect(toEpoch(String(t))).toBe(t);
    expect(toEpoch("not a time")).toBeNull();
  });
  it("formats in UTC with seconds, the year only when it differs", () => {
    const now = Date.UTC(2026, 11, 3);
    expect(formatEventTime("2026-12-03T14:22:05Z", now)).toBe("Dec 3, 14:22:05");
    expect(formatEventTime("2025-01-09T01:02:03Z", now)).toBe("Jan 9, 2025, 01:02:03");
    expect(formatEventTime("", now)).toBe("—");
  });
});
