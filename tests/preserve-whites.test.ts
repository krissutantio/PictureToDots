import { describe, expect, it } from "vitest";
import type { DotMark } from "../src/dots";
import { preserveWhiteMarks } from "../src/preserve-whites";
import type { Artwork, Marker } from "../src/types";

const size = 16;
const geometry = { left: 10, top: 16, pitch: 8, diameter: 6, font: 5 };
function sample(hex = "#59697a") {
  const palette: Marker[] = ["#efa2af", hex, "#131415"].map((hex, i) => ({
    hex,
    enabled: true,
    id: String(i),
    name: "test " + i,
  }));
  const art: Artwork = {
    mode: "dots",
    width: 4,
    height: 4,
    assignments: Array(16).fill(0),
    palette,
    regions: [],
    dotField: {
      width: size,
      height: size,
      assignments: Array(size * size).fill(0),
    },
  };
  return art;
}
function mark(x: number, y: number, color = 0): DotMark {
  return {
    x: geometry.left + 2 * x + 1,
    y: geometry.top + 2 * y + 1,
    id: x + y * size,
    cell: Math.floor(x / 4) + Math.floor(y / 4) * 4,
    color,
    diameter: 6,
    font: 5,
    footprint: 6,
  };
}
function sourceAt(value: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = value(i % size, Math.floor(i / size));
    data.set([v, v, v, 255], i * 4);
  }
  return data;
}

describe("Preserve whites", () => {
  it("reserves bright paper, diffuses gray shading and keeps dark detail, source order and physical placement", () => {
    const raw = [mark(6, 11), mark(6, 3), mark(6, 7), mark(10, 10, 2)];
    const original = structuredClone(raw);

    // A true light gray (>= 175 luma) keeps the full shading curve.
    const lightArt = sample("#b8bcc0");
    const lightData = sourceAt((x) => (x < 8 ? 200 : 255));
    const lightResult = preserveWhiteMarks(
      lightArt,
      geometry,
      raw,
      [],
      lightData,
      lightArt.palette,
    );
    expect(lightResult).toEqual([
      { ...raw[1], color: 1 },
      { ...raw[2], color: 1 },
      raw[3],
    ]);

    // A dark neutral (Maui 18 #4b5f71, ~92 luma) leaves bright off-white pure
    // paper, uses less shading than light gray on moderate off-white, and
    // still shades deeper shadows across a column of marks.
    const darkArt = sample("#4b5f71");
    expect(
      preserveWhiteMarks(
        darkArt,
        geometry,
        raw,
        [],
        sourceAt(() => 235),
        darkArt.palette,
      ),
    ).toEqual([raw[3]]);
    expect(
      preserveWhiteMarks(
        darkArt,
        geometry,
        raw,
        [],
        lightData,
        darkArt.palette,
      ),
    ).toEqual([raw[3]]);
    const shadowData = sourceAt(() => 175);
    const darkShadow = preserveWhiteMarks(
      darkArt,
      geometry,
      raw,
      [],
      shadowData,
      darkArt.palette,
    );
    expect(darkShadow).toEqual([{ ...raw[0], color: 1 }, raw[3]]);
    expect(raw).toEqual(original);
    expect(
      preserveWhiteMarks(
        darkArt,
        geometry,
        raw,
        [],
        shadowData,
        darkArt.palette,
      ),
    ).toEqual(darkShadow);
    expect(
      preserveWhiteMarks(
        darkArt,
        geometry,
        raw,
        [],
        sourceAt(() => 255),
        darkArt.palette,
      ),
    ).toEqual([raw[3]]);
  });
  it("ramps shading smoothly with neutral lightness without a cutoff cliff", () => {
    const raw = [2, 4, 6, 8, 10, 12].map((y) => mark(6, y));
    const data = sourceAt(() => 190);
    const countShaded = (hex: string) => {
      const art = sample(hex);
      return preserveWhiteMarks(art, geometry, raw, [], data, art.palette)
        .length;
    };
    const dark = countShaded("#4b5f71"); // ~92 luma (darkness = 1)
    const mid = countShaded("#898989"); // 137 luma (darkness ~ 0.51)
    const light = countShaded("#b8bcc0"); // ~187 luma (darkness = 0)
    const lighter = countShaded("#c8c8c8"); // 200 luma (darkness = 0)
    expect(dark).toBe(1);
    expect(mid).toBe(2);
    expect(light).toBe(5);
    expect(dark).toBeLessThan(mid);
    expect(mid).toBeLessThan(light);
    expect(light).toBe(lighter);
    // Keep meanCutoff capped at 248 just below gray.light = 175 (no 1-level step).
    // Every 3x3 contains eight 248 pixels and one 249 pixel (mean ≈ 248.11, avoiding
    // the 9*(248/9) float rounding artifact). With 52 marks in column 1, accumulated
    // error reaches ~0.56 >= 0.5, so the unfixed cutoff would emit a dot here.
    const justBelow = sample("#aeaeae"); // 174 luma
    const cutoffData = sourceAt((x, y) =>
      x % 3 === 0 && y % 3 === 0 ? 249 : 248,
    );
    const columnMarks = [4, 5, 6, 7].flatMap((x) =>
      Array.from({ length: 13 }, (_, idx) => mark(x, idx + 1)),
    );
    expect(
      preserveWhiteMarks(
        justBelow,
        geometry,
        columnMarks,
        [],
        cutoffData,
        justBelow.palette,
      ),
    ).toEqual([]);
  });
  it("reclaims a dot on measured neutral seams outside detected faces", () => {
    const art = sample(),
      raw = [mark(8, 8)];
    const data = sourceAt((x) => (x === 8 ? 195 : 245));
    expect(
      preserveWhiteMarks(art, geometry, raw, [], data, art.palette),
    ).toEqual([{ ...raw[0], color: 1 }]);
    const faces = [{ box: { x: 0.25, y: 0.25, width: 0.5, height: 0.5 } }];
    expect(
      preserveWhiteMarks(art, geometry, raw, faces, data, art.palette),
    ).toEqual([]);
  });
  it("leaves saturated colors and transparent crops alone", () => {
    const art = sample(),
      raw = [mark(6, 6)];
    const data = sourceAt(() => 248);
    for (let i = 2; i < data.length; i += 4) data[i] = 170;
    expect(preserveWhiteMarks(art, geometry, raw, [], data, art.palette)).toBe(
      raw,
    );
    expect(
      preserveWhiteMarks(
        art,
        geometry,
        raw,
        [],
        new Uint8ClampedArray(data.length),
        art.palette,
      ),
    ).toBe(raw);
  });
  it("uses no disabled, unselected, paper-white or too-dark substitute", () => {
    const raw = [mark(8, 8)];
    const data = sourceAt((x) => (x === 8 ? 195 : 245));
    for (const hex of ["#44331e", "#ffffff", "#ff33ff"]) {
      const art = sample(hex),
        markers = [
          ...art.palette,
          { id: "extra", name: "Gray", hex: "#787878", enabled: true },
        ];
      expect(preserveWhiteMarks(art, geometry, raw, [], data, markers)).toBe(
        raw,
      );
    }
    const art = sample();
    const enabled = art.palette.map((m, index) => ({
      ...m,
      enabled: index !== 1,
    }));
    expect(preserveWhiteMarks(art, geometry, raw, [], data, enabled)).toBe(raw);
  });
});
