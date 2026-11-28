import { describe, expect, it } from "vitest";
import { importanceMap } from "../src/features";
import { matchOriginalFaceAnchors } from "../src/face-treatment";
import { simplifySubject } from "../src/subject-simplify";
import type {
  Box,
  FeatureData,
  ImportanceStroke,
  SubjectAnalysis,
} from "../src/subject-types";
import { defaults, type Settings } from "../src/types";

const settings: Settings = { ...defaults, priority: "Subject Silhouette" };
const fullCrop = { x: 0, y: 0, width: 1, height: 1 };
const map = (size: number): FeatureData => ({
  importance: new Float32Array(size),
  edges: new Float32Array(size),
  protected: new Uint8Array(size),
  strength: 0.7,
});
const image = (
  w: number,
  h: number,
  color: (x: number, y: number) => number[],
) =>
  new Uint8ClampedArray(
    Array.from({ length: w * h }, (_, i) => [
      ...color(i % w, Math.floor(i / w)),
      255,
    ]).flat(),
  );
const pixel = (data: Uint8ClampedArray, w: number, x: number, y: number) => [
  ...data.slice((y * w + x) * 4, (y * w + x) * 4 + 3),
];
const detectedFace = (w: number, h: number, box: Box): SubjectAnalysis => ({
  width: w,
  height: h,
  saliency: [],
  edges: [],
  box,
  faces: [
    {
      box,
      points: [],
      groups: { eyes: [], brows: [], nose: [], mouth: [], oval: [] },
    },
  ],
  kind: "Portrait",
  method: "face landmarks",
  confidence: 0.6,
  message: "",
  modelStatus: "ready",
});

describe("subject preparation", () => {
  it("reduces background variation without erasing it or changing original pixels", () => {
    const w = 16,
      h = 16;
    const data = image(w, h, (x) => [170 + x, 165 + x, 150 + x]);
    const original = data.slice();
    const result = simplifySubject(
      data,
      w,
      h,
      { ...settings, backgroundSimplification: 100 },
      undefined,
      fullCrop,
      map(w * h),
    );
    expect(pixel(result.data, w, 2, 2)).toEqual(pixel(result.data, w, 12, 2));
    expect(pixel(result.data, w, 2, 2)[0]).toBeLessThan(200);
    expect(data).toEqual(original);
    const unchanged = simplifySubject(
      data,
      w,
      h,
      { ...settings, backgroundSimplification: 0 },
      undefined,
      fullCrop,
      map(w * h),
    );
    expect(unchanged.data).toEqual(data);
  });

  it("retains connected neutral background and enclosed/protected pale tones", () => {
    const w = 7,
      h = 7;
    const wall = [165, 154, 119],
      cloth = [195, 190, 188],
      boundary = [38, 32, 37];
    const data = image(w, h, (x, y) => {
      if (y === 0 && x < 2) return cloth;
      if (x === 3 && y === 3) return cloth;
      if (x >= 2 && x <= 4 && y >= 2 && y <= 4) return boundary;
      return wall;
    });
    const original = data.slice();
    const features = map(w * h);
    features.protected[0] = 1;
    features.importance[1] = 0.95;
    const result = simplifySubject(
      data,
      w,
      h,
      settings,
      undefined,
      fullCrop,
      features,
    );

    expect(pixel(result.data, w, 0, 4)).toEqual(wall);
    expect(pixel(result.data, w, 1, 5)).toEqual(wall);
    expect(pixel(result.data, w, 1, 3)).toEqual(wall);
    expect(pixel(result.data, w, 2, 3)).toEqual(boundary);
    expect(pixel(result.data, w, 3, 3)).toEqual(cloth);
    expect(pixel(result.data, w, 0, 0)).toEqual(cloth);
    expect(pixel(result.data, w, 1, 0)).toEqual(cloth);
    expect(result.foreground[3 * w + 3]).toBeGreaterThan(
      result.foreground[4 * w],
    );
    expect(data).toEqual(original);
  });

  it("preserves the observed background when paper is disabled", () => {
    const data = image(4, 4, () => [195, 190, 188]);
    const result = simplifySubject(
      data,
      4,
      4,
      { ...settings, white: false },
      undefined,
      fullCrop,
      map(16),
    );
    expect(result.data).toEqual(data);
  });

  it("blurs only the rotated and cropped face region without changing original pixels", () => {
    const w = 12,
      h = 12;
    const box: Box = { x: 0.125, y: 0.125, width: 0.25, height: 0.25 };
    const crop: Box = { x: 0.375, y: 0, width: 0.5, height: 0.5 };
    const dark = [35, 26, 29],
      low = [178, 124, 105],
      middle = [183, 128, 108],
      high = [193, 136, 114];
    const shades = [low, middle, high];
    const data = image(w, h, (x, y) =>
      x === 8 && y === 5 ? dark : shades[x % 3],
    );
    const original = data.slice();
    const result = simplifySubject(
      data,
      w,
      h,
      { ...settings, rotation: 90 },
      detectedFace(w, h, box),
      crop,
      map(w * h),
    );

    expect(pixel(result.data, w, 7, 5)).not.toEqual(pixel(data, w, 7, 5));
    expect(pixel(result.data, w, 3, 4)).toEqual(low);
    expect(pixel(result.data, w, 6, 2)).toEqual(low);
    expect(data).toEqual(original);
    const originalTreatment = simplifySubject(
      data,
      w,
      h,
      { ...settings, rotation: 90 },
      detectedFace(w, h, box),
      crop,
      map(w * h),
      undefined,
      [box],
    );
    expect(originalTreatment.data).toEqual(data);
  });

  it("uses an anchor only for a unique source-space face match", () => {
    const anchor = { x: 0.125, y: 0.125, width: 0.25, height: 0.25 };
    const shifted = { ...anchor, x: anchor.x + 0.01 };
    const faraway = { ...anchor, x: 0.65 };
    const [target] = detectedFace(12, 12, shifted).faces;
    const [other] = detectedFace(12, 12, faraway).faces;
    const [exact] = detectedFace(12, 12, anchor).faces;
    const third = { ...anchor, x: anchor.x - 0.01 };
    const [ambiguous] = detectedFace(12, 12, third).faces;
    expect(matchOriginalFaceAnchors([other, target], [anchor])).toEqual(
      new Map([[target, anchor]]),
    );
    expect(matchOriginalFaceAnchors([target, other], [anchor])).toEqual(
      new Map([[target, anchor]]),
    );
    expect(matchOriginalFaceAnchors([target, ambiguous], [anchor]).size).toBe(
      0,
    );
    expect(matchOriginalFaceAnchors([target, exact], [anchor])).toEqual(
      new Map([[exact, anchor]]),
    );
    expect(matchOriginalFaceAnchors([target], [anchor, third]).size).toBe(0);
    expect(matchOriginalFaceAnchors([], [anchor]).size).toBe(0);
  });

  it("keeps an ignored portion of a dark structure unreserved and supports zero texture removal", () => {
    const w = 56,
      h = 56;
    const dark = [25, 25, 25];
    const data = image(w, h, (x, y) =>
      x >= 13 && x < 43 && (y === 26 || y === 27) ? dark : [205, 155, 126],
    );
    const analysis = detectedFace(w, h, {
      x: 0.125,
      y: 0.125,
      width: 0.75,
      height: 0.75,
    });
    const ignored = 26 * w + 24,
      retained = ignored + 1,
      isolated = 36 * w + 24;
    const evidence = new Float32Array(w * h);
    evidence[isolated] = 0.5;
    const features = map(w * h);
    features.edges[ignored] = 0.9;
    features.edges[retained] = 0.9;
    features.suppressed = new Uint8Array(w * h);
    features.suppressed[ignored] = 1;
    const enabled = simplifySubject(
      data,
      w,
      h,
      settings,
      analysis,
      fullCrop,
      features,
      evidence,
    );
    expect(pixel(enabled.data, w, 24, 26)).toEqual(dark);
    expect(enabled.evidence?.[ignored]).toBe(0);
    expect(enabled.evidence?.[retained]).toBeGreaterThan(0.22);
    expect(enabled.evidence?.[isolated]).toBe(0);
    expect(evidence[isolated]).toBe(0.5);

    const disabled = simplifySubject(
      data,
      w,
      h,
      { ...settings, backgroundSimplification: 0, textureRemoval: 0 },
      analysis,
      fullCrop,
      features,
      evidence,
    );
    expect(disabled.data).toEqual(data);
    expect(disabled.evidence).toEqual(evidence);
  });

  it("uses the latest explicit brush stroke to preserve a thin detail through crop and rotation", () => {
    const w = 56,
      h = 56;
    const crop = { x: 0.375, y: 0, width: 0.5, height: 0.5 };
    const analysis = detectedFace(w, h, {
      x: 0.125,
      y: 0.125,
      width: 0.25,
      height: 0.25,
    });
    const rotated = { ...settings, rotation: 90 };
    const dark = [35, 29, 29];
    const data = image(w, h, (x, y) =>
      y === 28 && x >= 37 && x <= 49 ? dark : [205, 155, 126],
    );
    const original = data.slice();
    const x = 43,
      y = 28,
      i = y * w + x;
    const sourcePoint = {
      x: crop.y + ((y + 0.5) / h) * crop.height,
      y: 1 - (crop.x + ((x + 0.5) / w) * crop.width),
    };
    analysis.faces[0].groups = {
      eyes: [[{ x: 0.21, y: 0.23 }], [{ x: 0.29, y: 0.23 }]],
      brows: [[{ x: 0.21, y: 0.21 }], [{ x: 0.29, y: 0.21 }]],
      nose: [sourcePoint],
      mouth: [{ x: 0.25, y: 0.3 }],
      oval: [{ x: 0.25, y: 0.36 }],
    };
    const keep: ImportanceStroke = {
      points: [sourcePoint],
      radius: 0.019,
      value: 1,
    };
    const simplify: ImportanceStroke = { ...keep, value: -1 };
    const evidence = new Float32Array(w * h);
    evidence[i] = 0.5;
    const prepare = (strokes: ImportanceStroke[]) => {
      const features = importanceMap(
        w,
        h,
        30,
        rotated,
        analysis,
        strokes,
        crop,
        rotated.rotation,
      );
      // An automatically protected point is still eligible for face blur.
      if (!strokes.length) expect(features.protected[i]).toBe(1);
      return simplifySubject(
        data,
        w,
        h,
        rotated,
        analysis,
        crop,
        features,
        evidence,
      );
    };
    const baseline = prepare([]);
    const kept = prepare([keep]);
    const simplified = prepare([keep, simplify]);
    const restored = prepare([keep, simplify, keep]);

    expect(pixel(baseline.data, w, x, y)[0]).toBeGreaterThan(150);
    expect(pixel(kept.data, w, x, y)).toEqual(dark);
    expect(kept.evidence?.[i]).toBe(0.5);
    expect(pixel(kept.data, w, 48, y)).toEqual(pixel(baseline.data, w, 48, y));
    expect(simplified.data).toEqual(baseline.data);
    expect(simplified.evidence?.[i]).toBe(0);
    expect(restored.data).toEqual(kept.data);
    expect(restored.evidence).toEqual(kept.evidence);
    expect(data).toEqual(original);
  });
});
