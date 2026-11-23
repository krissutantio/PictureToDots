import { describe, expect, it } from "vitest";
import palette from "../src/palettes.json";
import { processPixels, rgb } from "../src/processing";
import { defaults, type Marker, type Settings } from "../src/types";

const silhouette: Settings = {
  ...defaults,
  priority: "Subject Silhouette",
  smoothing: 0,
};

const pixels = (hex: string[]) =>
  new Uint8ClampedArray(hex.flatMap((color) => [...rgb(color), 255]));

describe("paper tones in Subject Silhouette", () => {
  it("keeps pale walls and garment folds while leaving measured white as paper", () => {
    const data = pixels([
      "#c1bcb9", // Daylit pale wall.
      "#c1bcb9", // A garment fold with the same measured tone.
      "#dddbdc", // Garment highlight.
      "#eeeeee", // Bright gray still carries ink.
      "#faf9f7", // Near-white paper.
      "#ffffff", // Uncolored paper or crop margin.
    ]);
    const original = data.slice();
    const art = processPixels(data, 6, 1, silhouette, palette.markers, {
      importance: new Float32Array(6),
      edges: new Float32Array(6),
      protected: new Uint8Array(6),
      strength: 0.7,
      subjectForeground: new Float32Array([0, 1, 1, 0, 0, 0]),
    });

    expect(art.assignments.map((color) => color === -1)).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
    ]);
    expect(data).toEqual(original);
  });

  it("fits the palette to inked areas and honors the paper toggle", () => {
    const markers: Marker[] = [
      { id: "pink", name: "Pink", hex: "#d8b0b8", enabled: true },
      { id: "ink", name: "Ink", hex: "#292631", enabled: true },
      { id: "gray", name: "Gray", hex: "#c1bcb9", enabled: false },
    ];
    const data = pixels([...Array(19).fill("#ffffff"), "#292631"]);
    const settings = { ...silhouette, colors: 1 };
    const process = (s: Settings) => processPixels(data, 20, 1, s, markers);

    const paper = process(settings);
    expect(paper.palette.map(({ id }) => id)).toEqual(["ink"]);
    expect(paper.assignments).toEqual([...Array(19).fill(-1), 0]);

    const fullInk = process({ ...settings, white: false });
    expect(fullInk.assignments).toEqual(Array(20).fill(0));
    expect(fullInk.palette.map(({ id }) => id)).toEqual(["pink"]);

    for (const s of [
      { ...settings, priority: "Color Accuracy" as const },
      { ...settings, priority: "Portrait Simplification" as const },
      { ...settings, mode: "lines" as const },
    ]) {
      const art = process(s);
      // The legacy modes retain their original palette fitting.
      expect(art.palette.map(({ id }) => id)).toEqual(["pink"]);
    }
  });

  it("removes the border background only when explicitly requested", () => {
    const markers = [
      { id: "gray", name: "Gray", hex: "#c1bcb9", enabled: true },
      { id: "red", name: "Red", hex: "#95202b", enabled: true },
    ];
    const colors = Array(25).fill("#c1bcb9");
    colors[12] = "#95202b";
    const data = pixels(colors);
    const kept = processPixels(data, 5, 5, silhouette, markers);
    expect(kept.assignments.every((cell) => cell >= 0)).toBe(true);

    const removed = processPixels(
      data,
      5,
      5,
      { ...silhouette, background: "remove", white: false },
      markers,
    );
    expect(removed.assignments.filter((cell) => cell === -1)).toHaveLength(24);
    expect(removed.palette[removed.assignments[12]]?.id).toBe("red");
  });

  it("keeps paper and ink separate when simplifying small border regions", () => {
    const marker = { id: "gray", name: "Gray", hex: "#c1bcb9", enabled: true };
    const settings = { ...silhouette, background: "simplify" as const };
    for (const [surround, center] of [
      ["#ffffff", marker.hex],
      [marker.hex, "#ffffff"],
    ]) {
      const colors = Array(25).fill(surround);
      colors[2] = center;
      const art = processPixels(pixels(colors), 5, 5, settings, [marker]);
      expect(art.assignments[2]).toBe(center === "#ffffff" ? -1 : 0);
      expect(art.assignments[1]).toBe(surround === "#ffffff" ? -1 : 0);
    }
  });

  it("preserves a small measured gray detail surrounded by paper", () => {
    const markers: Marker[] = [
      { id: "pink", name: "Pink", hex: "#d28b9d", enabled: true },
      { id: "gray", name: "Gray", hex: "#666666", enabled: true },
    ];
    const data = pixels([
      ...Array(4).fill("#ffffff"),
      "#c1bcb9",
      ...Array(4).fill("#ffffff"),
    ]);
    const baseline = processPixels(
      data,
      3,
      3,
      { ...silhouette, priority: "Color Accuracy" },
      markers,
    );
    expect(baseline.palette[baseline.assignments[4]]?.id).toBe("pink");
    for (const settings of [
      { ...silhouette, smoothing: 1 },
      { ...silhouette, dither: true },
    ]) {
      const art = processPixels(data, 3, 3, settings, markers);
      expect(art.palette[art.assignments[4]]?.id).toBe("gray");
      expect(art.assignments.filter((color) => color === -1)).toHaveLength(8);
    }
  });
});
