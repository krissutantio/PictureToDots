import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { analyzeCrop, recoverCropFaces } from "../src/crop-recovery";
import { findAdditionalFaces } from "../src/face-search";
import { loadImage } from "../src/samples";
import type { Face, SubjectAnalysis } from "../src/subject-types";
import { defaults, type Project } from "../src/types";

vi.mock("../src/crop-recovery", () => ({
  analyzeCrop: vi.fn(),
  recoverCropFaces: vi.fn(),
}));
vi.mock("../src/samples", () => ({ loadImage: vi.fn() }));
const detect = vi.mocked(analyzeCrop);
const recover = vi.mocked(recoverCropFaces);
const rect = { x: 0, y: 0, width: 1, height: 1 };
const input = {
  rect,
  width: 36,
  height: 39,
  inputWidth: 144,
  inputHeight: 156,
  data: new Uint8ClampedArray(),
  baselineData: new Uint8ClampedArray(),
};
const project = (faces: Face[] = []) =>
  ({
    image: "photo",
    settings: { ...defaults, priority: "Portrait Simplification" },
    analysis: { faces },
  }) as unknown as Project;
const face = (x = 0.5, y = 0.5, width = 0.2): Face => ({
  box: { x: x - width / 2, y: y - width / 2, width, height: width },
  points: [{ x, y }],
  groups: {
    eyes: [[{ x: x - width / 4, y }], [{ x: x + width / 4, y }]],
    brows: [],
    nose: [],
    mouth: [],
    oval: [],
  },
});
const result = (faces: Face[]) =>
  ({ faces, modelStatus: "ready" }) as SubjectAnalysis;
const run = (p: Project, signal = new AbortController().signal) =>
  findAdditionalFaces(p, input, signal, () => {});
function tiles(hits: Record<number, Face[]>, confirmation: Face[] = []) {
  for (let i = 0; i < 9; i++)
    detect.mockResolvedValueOnce(result(hits[i] ?? []));
  detect.mockResolvedValue(result(confirmation));
}

beforeEach(() => {
  vi.mocked(loadImage).mockResolvedValue({} as HTMLImageElement);
  recover.mockResolvedValue(undefined);
  detect.mockResolvedValue(result([]));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.useRealTimers();
});

it("keeps recovered landmarks and deduplicates overlapping detections before verification", async () => {
  const original = face(0.23, 0.23, 0.092);
  const p = project([face(0.1, 0.9)]);
  recover.mockResolvedValue([original]);
  tiles({ 0: [face()], 4: [face(0.53), face()] }, [face(0.5, 0.5, 1 / 3.25)]);
  const { faces, added } = await run(p);
  expect(added).toBe(1);
  expect(faces[0]).toBe(original);
  expect(faces[1].points[0].x).toBeCloseTo(0.5);
  expect(faces[1].box.width).toBeCloseTo(0.092);
  expect(p.analysis?.faces[0].points[0].x).toBe(0.1);
  expect(detect).toHaveBeenCalledTimes(10);
  expect(loadImage).toHaveBeenCalledTimes(1);
});

it("preserves approved faces ahead of automatic recovery and caps the total at five", async () => {
  const saved = [
    face(0.1, 0.1, 0.05),
    face(0.9, 0.1, 0.05),
    face(0.1, 0.9, 0.05),
    face(0.9, 0.9, 0.05),
  ];
  const p = {
    ...project(),
    portraitFaces: { rect, rotation: 0, faces: saved },
  };
  tiles({ 1: [face()], 4: [face()] }, [face(0.5, 0.5, 1 / 3.25)]);
  const { faces, added } = await run(p);
  expect(recover).not.toHaveBeenCalled();
  expect(added).toBe(1);
  expect(faces.slice(0, 4)).toEqual(saved);
  expect(saved).toHaveLength(4);
  expect(detect).toHaveBeenCalledTimes(10);
});

it("rejects edge-clipped and sub-resolution hits before verification", async () => {
  tiles({ 0: [face(0.1), face(0.7, 0.7, 0.08)] });
  expect((await run(project())).added).toBe(0);
  expect(detect).toHaveBeenCalledTimes(9);
});

it.each([
  ["absent", []],
  ["displaced", [face(0.2, 0.5, 0.3)]],
  ["wrong eye spacing", [face(0.5, 0.5, 0.12)]],
] as const)(
  "rejects a candidate when confirmation is %s",
  async (_, confirmation) => {
    tiles({ 4: [face()] }, [...confirmation]);
    expect(await run(project())).toEqual({ faces: [], added: 0 });
    expect(detect).toHaveBeenCalledTimes(10);
  },
);

it("returns source coordinates for a rotated accepted crop", async () => {
  const p = project();
  p.settings.rotation = 90;
  tiles({ 0: [face()] }, [face(0.5, 0.5, 1 / 3.25)]);
  const { faces } = await run(p);
  expect(faces[0].points[0].x).toBeCloseTo(0.23);
  expect(faces[0].points[0].y).toBeCloseTo(0.77);
});

it("rejects a canceled verification even if a detector returns late", async () => {
  const controller = new AbortController();
  tiles({ 4: [face()] });
  detect.mockImplementationOnce(async () => {
    controller.abort();
    return result([face(0.5, 0.5, 1 / 3.25)]);
  });
  await expect(run(project(), controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(detect).toHaveBeenCalledTimes(10);
});

it("terminates a stalled local detector on timeout", async () => {
  vi.useFakeTimers();
  detect.mockImplementationOnce(
    (_, __, ___, signal) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      ),
  );
  const check = expect(run(project())).rejects.toThrow(/timed out/);
  await vi.advanceTimersByTimeAsync(30000);
  await check;
  expect(detect).toHaveBeenCalledTimes(1);
});
