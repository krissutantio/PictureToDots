import { describe, expect, it } from "vitest";
import { dotMarks, visibleInkIndices } from "../src/dots";
import { geometry } from "../src/processing";
import { autoShapeFills } from "../src/shape-auto-fill";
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

  it("keeps the measured ink of a contour-only accent when an interior is cleared", () => {
    const w = 48;
    const h = 36;
    const source = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const x = i % w;
      const y = Math.floor(i / w);
      const rgb =
        x === 18 && y >= 12 && y < 18
          ? [32, 32, 32]
          : x >= 8 && x < 40 && y >= 6 && y < 30
            ? [0, 215, 71]
            : [255, 255, 255];
      source.set([...rgb, 255], i * 4);
    }
    const art = processShapeDots(source, w, h, settings, markers);
    const legacy = processShapeDots(source, w, h, settings, markers, 1);
    const g = geometry(settings, w, h);
    const fills = autoShapeFills(art, settings.colors);
    const [inkBlack, inkGreen] = [0, 1];
    const black = art.regions.find(({ cells }) => cells.includes(12 * w + 18))!;
    const green = art.regions.find(({ cells }) => cells.includes(6 * w + 8))!;
    expect(Object.keys(fills)).toEqual([String(green.id)]);
    expect(
      art.shapeDots!.interiors.some(({ region }) => region === black.id),
    ).toBe(false);
    const contours = art.shapeDots!.contours;
    expect(contours).toContainEqual(
      expect.objectContaining({
        region: black.id,
        adjacentRegion: green.id,
        color: inkBlack,
      }),
    );
    expect(contours).toContainEqual(
      expect.objectContaining({ region: green.id, color: inkGreen }),
    );
    expect(dotMarks(art, settings, g, { shapeFills: {} })).toEqual(contours);
    const marks = dotMarks(art, settings, g, { shapeFills: fills });
    expect(visibleInkIndices(art, marks)).toEqual([inkBlack, inkGreen]);
    expect(
      dotMarks(art, settings, g, { shapeOutline: inkGreen }).every(
        ({ color }) => color === inkGreen,
      ),
    ).toBe(true);
    expect(
      dotMarks(legacy, settings, g).every(
        ({ region, color }) => region === undefined && color === inkBlack,
      ),
    ).toBe(true);
  });

  it("aligns interior rows to an elongated diagonal shape", () => {
    const w = 38;
    const h = 38;
    const source = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const x = i % w;
      const y = Math.floor(i / w);
      const inside = x + y > 11 && x + y < 64 && Math.abs(y - x) <= 4;
      source.set(inside ? [0, 215, 71, 255] : [255, 255, 255, 255], i * 4);
    }
    const art = processShapeDots(source, w, h, settings, markers);
    const region = art.regions.find(({ cells }) =>
      cells.includes(19 * w + 19),
    )!;
    const marks = art.shapeDots!.interiors.filter(
      (mark) => mark.region === region.id,
    );
    const rowProjection = (x: number, y: number) => (y - x).toFixed(5);
    const rows = new Map<string, number>();
    for (const { x, y } of marks) {
      const row = rowProjection(x, y);
      rows.set(row, (rows.get(row) ?? 0) + 1);
    }
    expect(rows.size).toBeGreaterThan(2);
    expect(Math.max(...rows.values())).toBeGreaterThan(10);
    expect(processShapeDots(source, w, h, settings, markers).shapeDots).toEqual(
      art.shapeDots,
    );
  });

  it("shares a filled neighbor’s ink with a narrow sampled transition to paper", () => {
    const w = 60;
    const h = 40;
    const source = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const x = i % w;
      const tone = x < 29 ? 255 : x === 29 ? 170 : 68;
      source.set([tone, tone, tone, 255], i * 4);
    }
    const palette = ["#444444", "#aaaaaa"].map((hex) => ({
      id: hex,
      name: hex,
      enabled: true,
      hex,
    }));
    const art = processShapeDots(source, w, h, settings, palette);
    const transition = art.regions.find(({ cells }) => cells.includes(29))!;
    expect(transition.color).toBe(1);
    expect(
      art.shapeDots!.interiors.some(({ region }) => region === transition.id),
    ).toBe(false);
    expect(art.shapeDots!.contours).toContainEqual(
      expect.objectContaining({ region: transition.id, color: 0 }),
    );
    const fills = autoShapeFills(art, settings.colors);
    expect(
      visibleInkIndices(
        art,
        dotMarks(art, settings, geometry(settings, w, h), {
          shapeFills: fills,
        }),
      ),
    ).toEqual([0]);
  });
});
