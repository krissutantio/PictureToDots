import { describe, expect, it } from "vitest";
import { dotMarks, visibleInkIndices } from "../src/dots";
import { geometry } from "../src/processing";
import { processShapeDots } from "../src/shape-dots";
import { defaults, type Marker, type Settings } from "../src/types";

const settings: Settings = {
  ...defaults,
  width: 8,
  height: 10,
  shapeDots: true,
  colors: 2,
  smoothing: 0,
};
const markers: Marker[] = [
  { id: "black", name: "Black", hex: "#202020", enabled: true },
  { id: "green", name: "Green", hex: "#00d747", enabled: true },
  { id: "yellow", name: "Yellow", hex: "#ffed00", enabled: true },
  { id: "disabled", name: "Disabled", hex: "#6428b9", enabled: false },
];

function colorBlocks() {
  const w = 32,
    h = 26;
  const source = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    source.set(x < 16 ? [199, 32, 48, 255] : [28, 112, 168, 255], i * 4);
  }
  return { w, h, source };
}

describe("shape-first dots", () => {
  it("traces source chromatic boundaries before matching inks", () => {
    const { w, h, source } = colorBlocks();
    const art = processShapeDots(source, w, h, { ...settings, colors: 1 }, [
      markers[0],
    ]);
    expect(art.regions).toHaveLength(2);
    expect(art.regions.every((region) => region.color === 0)).toBe(true);
    expect(art.shapeDots!.contours.length).toBeGreaterThan(25);
    expect(art.shapeDots!.interiors.some((mark) => mark.region === 0)).toBe(
      true,
    );
    expect(art.shapeDots!.interiors.some((mark) => mark.region === 1)).toBe(
      true,
    );
  });

  it("keeps outline positions fixed while selecting from the eligible inks", () => {
    const { w, h, source } = colorBlocks();
    const art = processShapeDots(source, w, h, settings, markers);
    const g = geometry(settings, w, h);
    const outline = dotMarks(art, settings, g);
    const chosen = art.palette.findIndex((m) => m.id === "yellow");
    const filled = dotMarks(art, settings, g, { shapeFills: { 0: chosen } });
    expect(art.palette.map((ink) => ink.id)).not.toContain("disabled");
    expect(filled.filter((mark) => mark.kind === "outline")).toEqual(outline);
    expect(
      filled.some((mark) => mark.kind === "fill" && mark.color === chosen),
    ).toBe(true);
    expect(
      filled.some((mark) => mark.kind === "fill" && mark.region === 1),
    ).toBe(false);
    expect(visibleInkIndices(art, filled)).toEqual([0, chosen]);
    const margin = (0.45 * 72) / 25.4;
    for (const [i, mark] of filled.entries()) {
      expect(mark.x - mark.footprint / 2).toBeGreaterThanOrEqual(g.left);
      expect(mark.y - mark.footprint / 2).toBeGreaterThanOrEqual(g.top);
      expect(mark.x + mark.footprint / 2).toBeLessThanOrEqual(
        g.left + w * g.pitch + 1e-8,
      );
      expect(mark.y + mark.footprint / 2).toBeLessThanOrEqual(
        g.top + h * g.pitch + 1e-8,
      );
      for (const other of filled.slice(0, i))
        expect(
          Math.hypot(mark.x - other.x, mark.y - other.y) -
            (mark.footprint + other.footprint) / 2,
        ).toBeGreaterThanOrEqual(margin - 1e-8);
    }
  });
});
