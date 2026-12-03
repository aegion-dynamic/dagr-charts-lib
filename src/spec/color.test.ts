import { describe, expect, it } from "vitest";
import { gradientId, interpolateStops, isPerRowColor, mix, parseHex, resolveColor } from "./color";
import { defaultTheme } from "./theme";

const sign = { rule: "sign", positive: { token: "positive" }, negative: { token: "negative" } } as const;

describe("resolveColor", () => {
  it("falls back to the palette slot of the series", () => {
    expect(resolveColor(undefined, { seriesIndex: 1 })).toBe(defaultTheme.palette[1]);
    expect(resolveColor(undefined, { seriesIndex: 9 })).toBe(defaultTheme.palette[1]);
  });

  it("resolves literals, palette slots and tokens", () => {
    expect(resolveColor("#123456")).toBe("#123456");
    expect(resolveColor({ palette: 3 })).toBe("#FFC000");
    expect(resolveColor({ token: "portfolio" })).toBe("#2C7A7B");
    expect(resolveColor({ token: "nope" })).toBe(defaultTheme.tokens.muted);
  });

  it("reads per-row colour fields", () => {
    expect(resolveColor({ field: "color" }, { row: { color: "#abcdef" } })).toBe("#abcdef");
    expect(resolveColor({ field: "color" }, { row: {}, seriesIndex: 2 })).toBe(defaultTheme.palette[2]);
  });

  it("applies the sign rule to the value", () => {
    expect(resolveColor(sign, { value: 0.2 })).toBe(defaultTheme.tokens.positive);
    expect(resolveColor(sign, { value: -0.2 })).toBe(defaultTheme.tokens.negative);
    expect(resolveColor(sign, { value: 0 })).toBe(defaultTheme.tokens.positive);
    expect(resolveColor({ ...sign, zero: "#000" }, { value: 0 })).toBe("#000");
    expect(resolveColor(sign, { value: null })).toBe(defaultTheme.tokens.muted);
  });

  it("interpolates colour scales from the row", () => {
    const seq = { scale: "sequential", field: "w", domain: [0, 1], range: ["#000000", "#ffffff"] } as const;
    expect(resolveColor(seq, { row: { w: 0.5 } })).toBe("#808080");
    expect(resolveColor(seq, { row: { w: 5 } })).toBe("#ffffff");
    const div = { scale: "diverging", field: "a", domain: [-1, 0, 1] } as const;
    expect(resolveColor(div, { row: { a: -1 } })).toBe(defaultTheme.scales.diverging[0]);
    expect(resolveColor(div, { row: { a: 0 } })).toBe(defaultTheme.scales.diverging[1]);
    expect(resolveColor(div, { row: { a: null } })).toBe(defaultTheme.tokens.muted);
  });

  it("resolves gradients to url() only when given an id", () => {
    const g = { gradient: { from: "#4472C4", to: "#4472C400" } };
    expect(resolveColor(g)).toBe("#4472C4");
    expect(resolveColor(g, { gradientId: "g1" })).toBe("url(#g1)");
  });
});

describe("helpers", () => {
  it("parses hex forms", () => {
    expect(parseHex("#fff")).toEqual([255, 255, 255, 255]);
    expect(parseHex("#00000080")).toEqual([0, 0, 0, 128]);
    expect(parseHex("red")).toBeNull();
  });

  it("mixes with alpha and snaps non-hex stops", () => {
    expect(mix("#000000", "#ffffff00", 0.5)).toBe("#80808080");
    expect(mix("red", "blue", 0.4)).toBe("red");
  });

  it("clamps scale input", () => {
    expect(interpolateStops(-5, [0, 1], ["#000000", "#ffffff"])).toBe("#000000");
  });

  it("flags per-row colours", () => {
    expect(isPerRowColor({ field: "c" })).toBe(true);
    expect(isPerRowColor(sign)).toBe(true);
    expect(isPerRowColor({ palette: 1 })).toBe(false);
    expect(isPerRowColor(undefined)).toBe(false);
  });

  it("makes safe gradient ids", () => {
    expect(gradientId("my chart", "a.b")).toBe("dagr-grad-my_chart-a_b");
  });
});
