import { rotateBox } from "./crop";
import { sampleGridDimensions } from "./input";
import { geometry } from "./processing";
import type { Box, Face } from "./subject-types";
import type { Settings } from "./types";

export function estimateFaceWidths(
  faces: readonly Pick<Face, "box">[],
  rect: Box,
  settings: Settings,
) {
  const { width, height } = sampleGridDimensions(settings);
  const { pitch } = geometry(settings, width, height);
  if (!(pitch > 0)) return null;

  return faces.map((face) => {
    const box = rotateBox(face.box, settings.rotation);
    const left = Math.max(0, box.x);
    const right = Math.min(1, box.x + box.width);
    const top = Math.max(0, box.y);
    const bottom = Math.min(1, box.y + box.height);
    const visibleWidth =
      Math.min(right, rect.x + rect.width) - Math.max(left, rect.x);
    const visibleHeight =
      Math.min(bottom, rect.y + rect.height) - Math.max(top, rect.y);
    const visible = visibleWidth > 0 && visibleHeight > 0;
    const partial =
      visibleWidth < right - left - 1e-9 || visibleHeight < bottom - top - 1e-9;
    const pitches = (visibleWidth / rect.width) * width;
    const cm = (pitches * pitch * 2.54) / 72;
    return { cm, pitches, visible, partial };
  });
}
