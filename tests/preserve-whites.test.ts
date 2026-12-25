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
    const art = sample(),
      raw = [mark(6, 11), mark(6, 3), mark(6, 7), mark(10, 10, 2)];
    const original = structuredClone(raw);
    const data = sourceAt((x) => (x < 8 ? 200 : 255));
    // Left sample column contributes ~0.43 ink per mark in reading order.
    const result = preserveWhiteMarks(
      art,
      geometry,
      raw,
      [],
      data,
      art.palette,
    );
    expect(result).toEqual([{ ...raw[2], color: 1 }, raw[3]]);
    expect(raw).toEqual(original);
    expect(
      preserveWhiteMarks(art, geometry, raw, [], data, art.palette),
    ).toEqual(result);
    expect(
      preserveWhiteMarks(
        art,
        geometry,
        raw,
        [],
        sourceAt(() => 255),
        art.palette,
      ),
    ).toEqual([raw[3]]);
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
