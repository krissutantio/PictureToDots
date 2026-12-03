import { describe, expect, it, vi } from "vitest";
import { dotMarks } from "../src/dots";
import { geometry, printWarnings, processPixels } from "../src/processing";
import {
  averageMaskColors,
  shapeMask,
  shapeMaskDefaults,
} from "../src/shape-mask";
import { defaults, type Artwork, type Settings } from "../src/types";
import type { Box, SubjectAnalysis } from "../src/subject-types";

const options = { ...shapeMaskDefaults, minSpeck: 0 };
const gray = (value: number) => [value, value, value, 255];
function image(
  w: number,
  h: number,
  color: (x: number, y: number) => number[],
) {
  return Uint8ClampedArray.from(
    Array.from({ length: w * h }, (_, i) =>
      color(i % w, Math.floor(i / w)),
    ).flat(),
  );
}
const count = (mask: Uint8Array) => mask.reduce((sum, value) => sum + value, 0);

describe("shape mask stages", () => {
  it("retains saturated light color and composites transparent ink onto paper", () => {
    const data = image(4, 1, (x) =>
      x === 0 ? [255, 255, 0, 255] : x === 1 ? [0, 0, 0, 0] : gray(255),
    );
    expect(shapeMask(data, 4, 1, 4, 1, options)).toEqual(
      Uint8Array.of(1, 0, 0, 0),
    );
    for (const mode of ["threshold", "dither"] as const) {
      const blank = image(16, 16, (x) => (x < 8 ? gray(255) : [0, 0, 0, 0]));
      for (const contrast of [0.5, 1, 2])
        expect(
          count(shapeMask(blank, 16, 16, 8, 8, { ...options, mode, contrast })),
        ).toBe(0);
    }
    const mixed = image(16, 8, (x) => (x < 8 ? gray(140) : gray(255)));
    const mask = shapeMask(mixed, 16, 8, 16, 8, {
      ...options,
      mode: "dither",
      threshold: 0.2,
    });
    expect(count(mask)).toBeGreaterThan(0);
    expect(mask.every((value, index) => index % 16 < 8 || value === 0)).toBe(
      true,
    );
  });

  it("thresholds first, so measured thin lines survive area coverage", () => {
    const data = image(8, 8, (x) => (x === 1 || x === 2 ? gray(0) : gray(255)));
    const high = { ...options, threshold: 0.8 };
    expect(shapeMask(data, 8, 8, 2, 2, high)).toEqual(
      Uint8Array.of(1, 0, 1, 0),
    );
    const single = image(8, 8, (x) => (x === 1 ? gray(0) : gray(255)));
    expect(count(shapeMask(single, 8, 8, 2, 2, high))).toBe(0);
    expect(shapeMask(single, 8, 8, 2, 2, { ...high, coverage: 0.25 })).toEqual(
      Uint8Array.of(1, 0, 1, 0),
    );
  });

  it("recovers a measured faint edge with the local threshold", () => {
    const data = image(24, 8, (x) =>
      gray(x < 12 ? 30 : x === 19 || x === 20 ? 205 : 245),
    );
    const global = shapeMask(data, 24, 8, 24, 8, options);
    const local = shapeMask(data, 24, 8, 24, 8, { ...options, local: 0.9 });
    expect(global[19]).toBe(0);
    expect(local[19]).toBe(1);
    expect(local[18]).toBe(0);
  });

  it("removes tiny 8-connected threshold components but leaves dither alone", () => {
    const data = image(7, 7, (x, y) =>
      gray(
        (x === 1 && y === 1) || (x === 2 && y === 2) || (x === 6 && y === 6)
          ? 0
          : 255,
      ),
    );
    const filtered = shapeMask(data, 7, 7, 7, 7, { ...options, minSpeck: 2 });
    expect(count(filtered)).toBe(2);
    expect(filtered[48]).toBe(0);
    const dither = { ...options, mode: "dither" as const };
    expect(shapeMask(data, 7, 7, 7, 7, { ...dither, minSpeck: 50 })).toEqual(
      shapeMask(data, 7, 7, 7, 7, dither),
    );
  });

  it("is deterministic, tracks a gradient, and reduces density at higher threshold", () => {
    const w = 48,
      h = 36;
    const data = image(w, h, (x) =>
      gray(255 - Math.round((x / (w - 1)) * 255)),
    );
    for (const mode of ["threshold", "dither"] as const) {
      const low = shapeMask(data, w, h, w, h, {
        ...options,
        mode,
        threshold: 0.25,
      });
      const high = shapeMask(data, w, h, w, h, {
        ...options,
        mode,
        threshold: 0.75,
      });
      expect(count(high)).toBeLessThan(count(low));
      expect(low).toEqual(
        shapeMask(data, w, h, w, h, { ...options, mode, threshold: 0.25 }),
      );
    }
    const dither = shapeMask(data, w, h, w, h, {
      ...options,
      mode: "dither",
      threshold: 0.5,
    });
    const quarters = [0, 0, 0, 0];
    dither.forEach((value, i) => {
      quarters[Math.floor((i % w) / 12)] += value;
    });
    expect(quarters[0]).toBeLessThan(quarters[1]);
    expect(quarters[1]).toBeLessThan(quarters[2]);
    expect(quarters[2]).toBeLessThan(quarters[3]);
  });

  it("keeps the exact legacy mask when subject-aware Dither is inactive or lacks a valid mixed field", () => {
    const data = image(16, 16, () => gray(140));
    const plain = { ...options, mode: "dither" as const };
    const enabled = { ...plain, subjectAwareV1: 1 as const };
    const foreground = new Float32Array(256);
    foreground.fill(1, 128);
    const legacy = shapeMask(data, 16, 16, 16, 16, plain);
    expect(
      shapeMask(data, 16, 16, 16, 16, plain, {
        foreground,
        backgroundDotReduction: 100,
      }),
    ).toEqual(legacy);
    for (const invalid of [
      undefined,
      new Float32Array(255),
      new Float32Array(256),
      new Float32Array(256).fill(1),
      foreground.map((value, i) => (i === 255 ? Number.NaN : value)),
      foreground.map((value, i) => (i === 255 ? 1.1 : value)),
    ])
      expect(
        shapeMask(data, 16, 16, 16, 16, enabled, {
          foreground: invalid,
          backgroundDotReduction: 100,
        }),
      ).toEqual(legacy);
    expect(
      shapeMask(data, 16, 16, 16, 16, enabled, {
        foreground,
        backgroundDotReduction: 0,
      }),
    ).toEqual(legacy);
    expect(
      shapeMask(
        data,
        16,
        16,
        16,
        16,
        { ...enabled, mode: "threshold" },
        {
          foreground,
          backgroundDotReduction: 100,
        },
      ),
    ).toEqual(shapeMask(data, 16, 16, 16, 16, options));
  });

  it("reduces the measured background drive before diffusion while keeping scene ink and paper", () => {
    const w = 24;
    const h = 24;
    const data = image(w, h, (x) => gray(x < 8 ? 0 : x < 16 ? 140 : 255));
    const foreground = Float32Array.from({ length: w * h }, (_, i) =>
      Number(i % w < 8),
    );
    const dither = {
      ...options,
      mode: "dither" as const,
      subjectAwareV1: 1 as const,
    };
    const run = (backgroundDotReduction: number) =>
      shapeMask(data, w, h, w, h, dither, {
        foreground,
        backgroundDotReduction,
      });
    const backgroundMarks = (mask: Uint8Array) =>
      count(mask.filter((_, i) => i % w >= 8 && i % w < 16));
    const strongest = run(100);
    expect(backgroundMarks(strongest)).toBeGreaterThan(0);
    expect(backgroundMarks(strongest)).toBeLessThan(backgroundMarks(run(50)));
    expect(backgroundMarks(run(50))).toBeLessThan(backgroundMarks(run(0)));
    expect(count(strongest.filter((_, i) => i % w < 8))).toBe(8 * h);
    expect(count(strongest.filter((_, i) => i % w >= 16))).toBe(0);
    expect(strongest).toEqual(run(100));
  });
});

const markers = [
  { id: "black", name: "Black", hex: "#000000", enabled: true },
  { id: "gold", name: "Gold", hex: "#b0a000", enabled: true },
  { id: "pink", name: "Pink", hex: "#ffb4c8", enabled: false },
];

async function workerArt(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  settings: Settings,
  analysis?: SubjectAnalysis,
  rect: Box = { x: 0, y: 0, width: 1, height: 1 },
) {
  let response: { art?: Artwork; error?: string } = {};
  const endpoint = {
    onmessage: (_: { data: unknown }) => {},
    postMessage(value: typeof response) {
      response = value;
    },
  };
  vi.stubGlobal("self", endpoint);
  try {
    vi.resetModules();
    await import("../src/processor.worker");
    endpoint.onmessage({
      data: {
        data,
        inputWidth: 4 * w,
        inputHeight: 4 * h,
        width: w,
        height: h,
        settings,
        markers,
        analysis,
        rect,
      },
    });
    expect(response.error).toBeUndefined();
    return response.art!;
  } finally {
    vi.unstubAllGlobals();
  }
}

describe("shape mask integration", () => {
  it("uses detected subject evidence in the crop and falls back for unanchored scenes", async () => {
    const w = 36;
    const h = 40;
    const data = image(4 * w, 4 * h, (x, y) =>
      gray(x >= 48 && x < 96 && y >= 40 && y < 120 ? 0 : 160),
    );
    const analysis: SubjectAnalysis = {
      width: 2,
      height: 2,
      saliency: [0, 0, 0, 0],
      edges: [0, 0, 0, 0],
      faces: [],
      kind: "General object",
      method: "object detector",
      modelStatus: "ready",
      confidence: 0.8,
      message: "",
      box: { x: 1 / 3, y: 1 / 4, width: 1 / 3, height: 1 / 2 },
    };
    const settings: Settings = {
      ...defaults,
      columns: w,
      backgroundDotReduction: 100,
      shapeMask: { ...options, mode: "dither" },
    };
    const enabled: Settings = {
      ...settings,
      shapeMask: { ...options, mode: "dither", subjectAwareV1: 1 },
    };
    const legacy = await workerArt(data, w, h, settings, analysis);
    const reduced = await workerArt(data, w, h, enabled, analysis);
    expect(reduced.assignments.filter((ink) => ink >= 0).length).toBeLessThan(
      legacy.assignments.filter((ink) => ink >= 0).length,
    );
    expect(reduced.assignments[20 * w + 18]).toBeGreaterThanOrEqual(0);
    expect(await workerArt(data, w, h, enabled)).toEqual(legacy);
    expect(
      await workerArt(data, w, h, enabled, {
        ...analysis,
        method: "image classifier + saliency",
      }),
    ).toEqual(legacy);
    expect(
      await workerArt(data, w, h, enabled, analysis, {
        x: 0,
        y: 0,
        width: 0.25,
        height: 1,
      }),
    ).toEqual(legacy);
  });

  it("matches averaged occupied colors, places only ON cells, and keeps exact cell centers", async () => {
    const w = 36,
      h = 40;
    const data = image(4 * w, 4 * h, (x) =>
      x < 16 ? [176, 160, 0, 255] : gray(255),
    );
    const s: Settings = {
      ...defaults,
      width: 8,
      height: 10,
      columns: w,
      colors: 1,
      shapeMask: options,
    };
    const art = await workerArt(data, w, h, s);
    expect(art.shapeMaskVersion).toBe(1);
    expect(art.dotField).toBeUndefined();
    expect(art.palette.map((marker) => marker.id)).toEqual(["gold"]);
    expect(art.assignments).toEqual(
      Array.from({ length: w * h }, (_, i) => (i % w < 4 ? 0 : -1)),
    );
    const g = geometry(s, w, h);
    const marks = dotMarks(art, s, g);
    expect(marks).toEqual(dotMarks(art, { ...s, stagger: false }, g));
    expect(marks).toHaveLength(4 * h);
    expect(printWarnings(s, art)).toEqual([]);
    expect(
      marks.every(
        (mark) =>
          mark.x === g.left + ((mark.cell % w) + 0.5) * g.pitch &&
          mark.id === mark.cell &&
          mark.diameter >= (s.minDot * 72) / 25.4 &&
          mark.diameter <= (s.diameter * 72) / 25.4 &&
          mark.footprint < g.pitch,
      ),
    ).toBe(true);
    expect(
      Array.from(
        averageMaskColors(
          Uint8ClampedArray.of(0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0),
          3,
          1,
          2,
          1,
        ),
      ),
    ).toEqual([85, 85, 85, 255, 255, 255]);
  });

  it("allows a supported adaptive dot to straddle paper only behind the version gate", async () => {
    const w = 40,
      h = 16;
    const data = image(4 * w, 4 * h, (x) =>
      gray(Math.floor(x / 4) === 20 ? 0 : 255),
    );
    const s: Settings = {
      ...defaults,
      width: 3,
      height: 7,
      columns: w,
      colors: 1,
      shapeMask: { ...options, adaptive: 1 },
    };
    const art = await workerArt(data, w, h, s);
    const g = geometry(s, w, h);
    expect(art.dotField?.shapeMaskV1).toBeDefined();
    const marks = dotMarks(art, s, g);
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.every((m) => m.cell % w === 20 && m.color === 0)).toBe(true);
    expect(marks.some((m) => m.diameter > g.pitch)).toBe(true);
    expect(marks.every((mark) => mark.diameter >= (s.minDot * 72) / 25.4)).toBe(
      true,
    );
    for (const [i, mark] of marks.entries())
      for (const other of marks.slice(0, i))
        expect(
          Math.hypot(mark.x - other.x, mark.y - other.y) + 1e-8,
        ).toBeGreaterThanOrEqual(
          (1.35 * (mark.footprint + other.footprint)) / 2 + 1.2,
        );
    const gated = dotMarks({ ...art, shapeMaskVersion: undefined }, s, g);
    expect(gated).toEqual(
      dotMarks(
        {
          ...art,
          dotField: { ...art.dotField!, shapeMaskV1: undefined },
          shapeMaskVersion: undefined,
        },
        s,
        g,
      ),
    );
    expect(gated).toHaveLength(0);
  });

  it("keeps a legacy unmasked conversion free of the new fields", () => {
    const pixels = image(2, 2, (x, y) => gray(x === y ? 0 : 255));
    const s = { ...defaults, colors: 1, smoothing: 0 };
    const art = processPixels(pixels, 2, 2, s, markers);
    expect(JSON.stringify(art)).toBe(
      '{"mode":"dots","width":2,"height":2,"assignments":[0,-1,-1,0],"palette":[{"id":"black","name":"Black","hex":"#000000","enabled":true}],"regions":[]}',
    );
  });
});
