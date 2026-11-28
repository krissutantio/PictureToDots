import type { Box, Face } from "./subject-types";

export const maxFaceAnchors = 20;

export function boxOverlap(a: Box, b: Box) {
  return (
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  );
}

export function sameFaceBox(a: Box, b: Box) {
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

export function overlapsFaceAnchor(a: Box, b: Box) {
  const overlap = boxOverlap(a, b);
  return overlap / (a.width * a.height + b.width * b.height - overlap) >= 0.6;
}

/** Tie treatment to a measured source region, keeping ambiguous re-detections dormant. */
export function matchOriginalFaceAnchors(
  faces: Face[],
  anchors: Box[] = [],
): Map<Face, Box> {
  const matches = new Map<Face, Box>();
  let remaining = anchors.filter(
    (anchor, i) =>
      anchors.findIndex((other) => sameFaceBox(anchor, other)) === i,
  );
  for (const match of [sameFaceBox, overlapsFaceAnchor]) {
    const candidates = new Map(
      faces.map((face) => [
        face,
        remaining.filter((anchor) => match(anchor, face.box)),
      ]),
    );
    const used = new Set<Box>();
    for (const [face, options] of candidates) {
      if (matches.has(face) || options.length !== 1) continue;
      const [anchor] = options;
      if (
        [...candidates.values()].filter((other) => other.includes(anchor))
          .length !== 1
      )
        continue;
      matches.set(face, anchor);
      used.add(anchor);
    }
    remaining = remaining.filter((anchor) => !used.has(anchor));
  }
  return matches;
}
