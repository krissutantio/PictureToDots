import { cropPoint, rotateBox, unrotatePoint } from "./crop";
import type { Box, Face, Point } from "./subject-types";

const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const inside = ({ x, y }: Point) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
const validBox = (b: Box) =>
  b.width > 0 &&
  b.height > 0 &&
  [b.x, b.y, b.width, b.height].every(Number.isFinite);

export function hasFaceInCrop(faces: Face[], rect: Box, rotation: number) {
  return (
    validBox(rect) &&
    faces.some(({ box }) => {
      const p = center(box);
      return validBox(box) && inside(p) && inside(cropPoint(p, rect, rotation));
    })
  );
}

// Crop detections are in the rotated, framed image. The renderer expects
// normalized coordinates in the original source, including for every contour.
export function mapCropFaces(
  faces: Face[],
  rect: Box,
  rotation: number,
): Face[] {
  if (!validBox(rect) || rotation % 90 !== 0) return [];
  const expand = ({ x, y }: Point) => ({
    x: rect.x + x * rect.width,
    y: rect.y + y * rect.height,
  });
  const sourcePoint = (p: Point) => unrotatePoint(expand(p), rotation);
  const sourcePath = (points: Point[]) => points.map(sourcePoint);
  const finite = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);
  return faces.flatMap(({ box, points, groups }) => {
    // Ignore detections centered in white margins. Do not clip landmarks
    // crossing an edge, which would change partial faces.
    if (!validBox(box) || !inside(center(box)) || !inside(expand(center(box))))
      return [];
    const paths = [
      points,
      ...groups.eyes,
      ...groups.brows,
      groups.nose,
      groups.mouth,
      groups.oval,
    ];
    if (!paths.every((path) => path.every(finite))) return [];
    const scaled = {
      ...expand(box),
      width: box.width * rect.width,
      height: box.height * rect.height,
    };
    return [
      {
        box: rotation === 0 ? scaled : rotateBox(scaled, -rotation),
        points: sourcePath(points),
        groups: {
          eyes: groups.eyes.map(sourcePath),
          brows: groups.brows.map(sourcePath),
          nose: sourcePath(groups.nose),
          mouth: sourcePath(groups.mouth),
          oval: sourcePath(groups.oval),
        },
      },
    ];
  });
}
