import { expect, it } from "vitest";
import { savedPortraitFaces } from "../src/portrait-faces";
import { validateProject } from "../src/storage";
import { defaults, type Project } from "../src/types";

const rect = { x: 0, y: -0.2, width: 1, height: 1.4 };
const point = { x: 0.4, y: 0.5 };
const box = { x: 0.2, y: 0.3, width: 0.3, height: 0.4 };
const face = {
  box,
  points: [point],
  groups: {
    eyes: [[point], [{ x: 0.5, y: 0.5 }]],
    brows: [[point], [point]],
    nose: [point],
    mouth: [point],
    oval: [point],
  },
};
function fixture(): Project {
  return {
    version: 1,
    id: "group",
    title: "Group",
    updated: 0,
    image: "data:image/jpeg;base64,",
    palette: {
      name: "Test",
      paper: "Plain",
      verified: false,
      markers: [{ id: "1", name: "First", enabled: true, hex: "#112233" }],
    },
    edits: {},
    settings: { ...defaults, priority: "Portrait Simplification" },
    framing: { cx: 0.5, cy: 0.5, zoom: 0.72, allowOutside: true },
    analysis: {
      width: 1,
      height: 1,
      saliency: [0.5],
      edges: [0.5],
      box,
      kind: "Portrait",
      method: "face landmarks",
      confidence: 0.6,
      message: "",
      modelStatus: "ready",
      faces: [face],
    },
    portraitFaces: {
      rect,
      rotation: 0,
      faces: [face, { ...face, box: { ...box, x: 0.6 } }],
    },
  };
}
it("keeps confirmed faces separate from the original analysis in project backups", () => {
  const p = JSON.parse(JSON.stringify(fixture()));
  expect(validateProject(p)).toBe(true);
  expect(savedPortraitFaces(p, { ...rect })).toHaveLength(2);
  expect(p.analysis.faces).toHaveLength(1);
  delete p.portraitFaces;
  expect(validateProject(p)).toBe(true);
  expect(savedPortraitFaces(p, rect)).toBeUndefined();
});
it("only reuses faces for portrait dots in the matching crop and orientation", () => {
  const p = fixture();
  expect(savedPortraitFaces(p, { ...rect, y: 0 })).toBeUndefined();
  expect(savedPortraitFaces({ ...p, cropReview: true }, rect)).toBeUndefined();
  for (const patch of [
    { rotation: 90 },
    { priority: "Maximum Recognizability" },
    { priority: "Subject Silhouette" },
    { mode: "lines" },
    { shapeDots: {} },
    { shapeMask: {} },
  ] as const) {
    expect(
      savedPortraitFaces(
        { ...p, settings: { ...p.settings, ...patch } as Project["settings"] },
        rect,
      ),
    ).toBeUndefined();
  }
});
it("rejects invalid face sets and geometry on import", () => {
  for (const patch of [
    { rotation: 45 },
    { rect: { ...rect, width: 0 } },
    { rect: { ...rect, y: NaN } },
    { faces: [] },
    { faces: Array(6).fill(face) },
    { faces: [{ ...face, groups: { ...face.groups, eyes: [] } }] },
    { faces: [{ ...face, points: [{ x: Infinity, y: 0.5 }] }] },
  ]) {
    const p = fixture();
    expect(
      validateProject({
        ...p,
        portraitFaces: { ...p.portraitFaces, ...patch },
      }),
    ).toBe(false);
  }
});
