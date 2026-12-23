import { expect, it } from "vitest";
import { cropPoint, rotateBox } from "../src/crop";
import { hasFaceInCrop, mapCropFaces } from "../src/crop-faces";
import type { Face, Point } from "../src/subject-types";

const rect = { x: 0.125, y: 0.25, width: 0.5, height: 0.625 };
const face: Face = {
  box: { x: 0.25, y: 0.125, width: 0.375, height: 0.5 },
  points: [
    { x: 0.25, y: 0.125 },
    { x: 0.625, y: 0.625 },
  ],
  groups: {
    eyes: [[{ x: 0.3125, y: 0.25 }], [{ x: 0.5, y: 0.25 }]],
    brows: [[{ x: 0.25, y: 0.1875 }], [{ x: 0.5, y: 0.1875 }]],
    nose: [{ x: 0.375, y: 0.3125 }],
    mouth: [{ x: 0.375, y: 0.5 }],
    oval: [{ x: 0.625, y: 0.375 }],
  },
};
it.each([0, 90, 180, 270])(
  "round trips every landmark, contour and box at %i degrees",
  (rotation) => {
    const original = structuredClone(face);
    const [source] = mapCropFaces([face], rect, rotation);
    expect(hasFaceInCrop([source], rect, rotation)).toBe(true);
    const rotated = rotateBox(source.box, rotation);
    const toCrop = (path: Point[]) =>
      path.map((p) => cropPoint(p, rect, rotation));
    const g = source.groups;
    expect({
      box: {
        x: (rotated.x - rect.x) / rect.width,
        y: (rotated.y - rect.y) / rect.height,
        width: rotated.width / rect.width,
        height: rotated.height / rect.height,
      },
      points: toCrop(source.points),
      groups: {
        eyes: g.eyes.map(toCrop),
        brows: g.brows.map(toCrop),
        nose: toCrop(g.nose),
        mouth: toCrop(g.mouth),
        oval: toCrop(g.oval),
      },
    }).toEqual(original);
    expect(face).toEqual(original);
  },
);
it("uses the center, including boundary points, rather than partial overlap", () => {
  const edge = { ...face, box: { x: 0.5, y: 0.75, width: 0.25, height: 0.25 } };
  const outside = { ...face, box: { ...edge.box, x: 0.51 } };
  expect(hasFaceInCrop([outside], rect, 0)).toBe(false);
  expect(hasFaceInCrop([outside, edge], rect, 0)).toBe(true);
  expect(hasFaceInCrop([edge], rect, 90)).toBe(true);
  expect(hasFaceInCrop([edge], rect, 180)).toBe(false);
  expect(hasFaceInCrop([], rect, 0)).toBe(false);
});
it("rejects centers in the white margin and preserves contours crossing the source edge", () => {
  const padded = { ...rect, x: -0.1875 };
  const blank = { ...face, box: { ...face.box, x: 0 } };
  const result = mapCropFaces([blank, face], padded, 90);
  expect(result).toHaveLength(1);
  expect(result[0].points[0].y).toBeGreaterThan(1);
  expect(hasFaceInCrop(result, padded, 90)).toBe(true);
});
it("discards invalid coordinates without dropping other faces", () => {
  const broken = structuredClone(face);
  broken.groups.eyes[1][0].y = NaN;
  expect(
    mapCropFaces(
      [broken, face, { ...face, box: { ...face.box, width: Infinity } }],
      rect,
      0,
    ),
  ).toEqual(mapCropFaces([face], rect, 0));
  expect(mapCropFaces([face], { ...rect, height: 0 }, 0)).toEqual([]);
  expect(hasFaceInCrop([face], { ...rect, width: NaN }, 0)).toBe(false);
});
