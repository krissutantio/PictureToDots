import { describe, expect, it } from "vitest";
import { artworkRatio, cropRect } from "../src/crop";
import { estimateFaceWidths } from "../src/crop-face-width";
import { sampleGridDimensions } from "../src/input";
import { geometry } from "../src/processing";
import { defaults } from "../src/types";

const face = { box: { x: 0.4, y: 0.35, width: 0.2, height: 0.3 } };
const full = { x: 0, y: 0, width: 1, height: 1 };
const settings = { ...defaults, columns: 40 };
const centered = { cx: 0.5, cy: 0.5, zoom: 1, allowOutside: true };

describe("estimated face width on paper", () => {
  it("uses the selected page geometry to convert nominal pitches to centimeters", () => {
    const small = estimateFaceWidths([face], full, settings)![0];
    const bigger = { ...settings, width: 8, height: 10 };
    const large = estimateFaceWidths([face], full, bigger)![0];

    for (const [measurement, paper] of [
      [small, settings],
      [large, bigger],
    ] as const) {
      const { width, height } = sampleGridDimensions(paper);
      expect(measurement.pitches).toBeCloseTo(8);
      expect(measurement.cm).toBeCloseTo(
        (8 * geometry(paper, width, height).pitch * 2.54) / 72,
      );
    }
    expect(large.cm).toBeGreaterThan(small.cm);
  });

  it("increases width in proportion to draft zoom while the face fits", () => {
    const ratio = artworkRatio(settings);
    const base = cropRect(400, 500, ratio, centered);
    const tighter = cropRect(400, 500, ratio, { ...centered, zoom: 2 });
    const wide = estimateFaceWidths([face], base, settings)![0];
    const close = estimateFaceWidths([face], tighter, settings)![0];

    expect(wide).toMatchObject({ visible: true, partial: false });
    expect(close).toMatchObject({ visible: true, partial: false });
    expect(close.pitches).toBeCloseTo(2 * wide.pitches);
    expect(close.cm).toBeCloseTo(2 * wide.cm);
  });

  it("uses the rotated face width and clips it to the crop", () => {
    const rotated = { ...settings, rotation: 90 };
    const all = estimateFaceWidths([face], full, rotated)![0];
    const rightHalf = { ...full, x: 0.5, width: 0.5 };
    const clipped = estimateFaceWidths([face], rightHalf, rotated)![0];

    expect(all.pitches).toBeCloseTo(12);
    expect(clipped).toMatchObject({ visible: true, partial: true });
    expect(clipped.pitches).toBeCloseTo((0.15 / 0.5) * 40);

    const belowFace = { ...rightHalf, y: 0.8, height: 0.2 };
    expect(estimateFaceWidths([face], belowFace, rotated)![0].visible).toBe(
      false,
    );
  });
});
