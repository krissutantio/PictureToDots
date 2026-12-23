import { describe, expect, it } from "vitest";
import { checkMarkerColor, reviewMarkerColors } from "../src/MarkerReview";
import type { Marker } from "../src/types";

const marker = (id: string, hex: string, enabled = true): Marker => ({
  id,
  hex,
  enabled,
  name: id,
});

describe("single swatch coverage", () => {
  it("finds the closest enabled marker and reports a strictly closer disabled marker", () => {
    const markers = [
      marker("far", "#ffffff"),
      marker("close", "#838383"),
      marker("closer", "#808080", false),
    ];
    const original = structuredClone(markers);
    const result = checkMarkerColor("#808080", markers);
    expect(result.enabled?.marker.id).toBe("close");
    expect(result.enabled?.deltaE).toBeGreaterThan(0);
    expect(result.closerDisabled?.marker.id).toBe("closer");
    expect(result.closerDisabled?.deltaE).toBe(0);
    expect(markers).toEqual(original);
  });

  it("does not report disabled ties or more distant disabled colors", () => {
    const result = checkMarkerColor("#808080", [
      marker("enabled", "#808080"),
      marker("disabled tie", "#808080", false),
      marker("disabled far", "#ffffff", false),
    ]);
    expect(result.enabled?.marker.id).toBe("enabled");
    expect(result.closerDisabled).toBeUndefined();
  });

  it("supports empty collections and collections without enabled ink", () => {
    expect(checkMarkerColor("#808080", [])).toEqual({
      enabled: undefined,
      closerDisabled: undefined,
    });
    expect(
      checkMarkerColor("#808080", [marker("disabled", "#808080", false)]),
    ).toMatchObject({ enabled: undefined, closerDisabled: { deltaE: 0 } });
  });
});

describe("marker color coverage review", () => {
  it("groups identical enabled RGB values regardless of hex case", () => {
    const markers = [
      marker("a", "#AbCdEf"),
      marker("b", "#abcdef"),
      marker("c", "#ABCDEF", false),
      marker("d", "#123456"),
    ];
    const { exact, near } = reviewMarkerColors(markers);
    expect(exact).toHaveLength(1);
    expect(exact[0].hex).toBe("#abcdef");
    expect(exact[0].markers.map((m) => m.id)).toEqual(["a", "b"]);
    expect(near).toEqual([]);
  });
  it("compares only distinct enabled RGB groups with Lab distance and no mutation", () => {
    const markers = [
      marker("a", "#808080"),
      marker("b", "#808080"),
      marker("c", "#838383"),
      marker("d", "#818181", false),
      marker("e", "#ffffff"),
    ];
    const original = structuredClone(markers);
    const { near } = reviewMarkerColors(markers);
    expect(near).toHaveLength(1);
    expect(near[0].first.hex).toBe("#808080");
    expect(near[0].second.hex).toBe("#838383");
    expect(near[0].deltaE).toBeGreaterThan(0);
    expect(near[0].deltaE).toBeLessThan(5);
    expect(markers).toEqual(original);
  });
  it("does not report matches with fewer than two enabled markers", () => {
    expect(reviewMarkerColors([marker("a", "#808080", false)])).toEqual({
      exact: [],
      near: [],
    });
  });
});
