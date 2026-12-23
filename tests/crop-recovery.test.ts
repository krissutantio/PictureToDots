import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recoverCropFaces } from "../src/crop-recovery";
import { analyzeSource } from "../src/analysis";
import { defaults, type Project } from "../src/types";
import type { SubjectAnalysis } from "../src/subject-types";
vi.mock("../src/analysis", () => ({ analyzeSource: vi.fn() }));
vi.mock("../src/samples", () => ({
  loadImage: async () => ({ width: 2000, height: 1200 }),
}));
const detect = vi.mocked(analyzeSource);
const rect = { x: 0.1, y: 0.1, width: 0.6, height: 0.7 };
const project = () =>
  ({
    image: "source",
    settings: { ...defaults, priority: "Portrait Simplification" },
    framing: { cx: 0.4, cy: 0.45, zoom: 2, allowOutside: false },
    analysis: { faces: [] },
  }) as unknown as Project;
const result = {
  faces: [
    {
      box: { x: 0.2, y: 0.2, width: 0.5, height: 0.5 },
      points: [],
      groups: { eyes: [], brows: [], nose: [], mouth: [], oval: [] },
    },
  ],
} as unknown as SubjectAnalysis;
const signal = new AbortController().signal;
beforeEach(() => {
  vi.stubGlobal("document", {
    createElement: () => ({
      getContext: () => ({
        fillRect: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        drawImage: vi.fn(),
      }),
    }),
  });
  detect.mockReset().mockResolvedValue(result);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("reuses successful landmarks across settings but invalidates on rotation, new source, crop or analysis", async () => {
  const p = project();
  const first = await recoverCropFaces(p, rect, signal);
  expect(first).toHaveLength(1);
  expect(
    await recoverCropFaces(
      { ...p, settings: { ...p.settings, colors: 5 } },
      { ...rect },
      signal,
    ),
  ).toBe(first);
  expect(detect).toHaveBeenCalledTimes(1);
  await recoverCropFaces({ ...p, image: "other" }, rect, signal);
  await recoverCropFaces({ ...p, image: "other" }, { ...rect, x: 0.2 }, signal);
  const rotated = {
    ...p,
    image: "other",
    settings: { ...p.settings, rotation: 90 as const },
  };
  await recoverCropFaces(rotated, { ...rect, x: 0.2 }, signal);
  await recoverCropFaces(
    { ...rotated, analysis: { ...p.analysis! } },
    { ...rect, x: 0.2 },
    signal,
  );
  expect(detect).toHaveBeenCalledTimes(5);
});
it("skips existing faces, pending crops and nonportrait processing", async () => {
  const p = project();
  for (const draft of [
    { ...p, analysis: result },
    { ...p, cropReview: true },
    { ...p, settings: defaults },
    { ...p, framing: undefined },
  ]) {
    expect(await recoverCropFaces(draft, rect, signal)).toBeUndefined();
  }
  expect(detect).not.toHaveBeenCalled();
});
it("falls back after timeout or failure without caching either", async () => {
  vi.useFakeTimers();
  const p = project();
  detect.mockImplementationOnce(
    (_, sig) =>
      new Promise((_, reject) =>
        sig.addEventListener("abort", () => reject(sig.reason)),
      ),
  );
  const slow = recoverCropFaces(p, rect, signal);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await slow).toBeUndefined();
  detect.mockRejectedValueOnce(Error("unavailable"));
  expect(await recoverCropFaces(p, rect, signal)).toBeUndefined();
  expect(await recoverCropFaces(p, rect, signal)).toHaveLength(1);
});
