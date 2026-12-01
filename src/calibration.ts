import { loadImage, normalizeFile } from "./samples";
import type { CalibrationCapture, Marker, Palette } from "./types";

export const swatchesPerSheet = 40;
export const captureTextLimit = 240;
export const isSwatchHex = (value: unknown): value is string =>
  typeof value === "string" && /^#[a-f\d]{6}$/i.test(value);

export type SwatchSample = {
  marker: Marker;
  index: number;
  sampled: string;
  likelyBlank: boolean;
};

export async function sampleCalibration(
  file: File,
  markers: Marker[],
  sheet: number,
): Promise<SwatchSample[]> {
  const offset = (sheet - 1) * swatchesPerSheet;
  const sheetMarkers = markers.slice(offset, offset + swatchesPerSheet);
  if (!sheetMarkers.length) throw Error("Choose a chart sheet with markers.");
  const image = await loadImage(await normalizeFile(file));
  const canvas = document.createElement("canvas");
  canvas.width = 540;
  canvas.height = 624;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const white = ctx.getImageData(3, 3, 12, 12).data;
  const reference = [0, 0, 0];
  for (let i = 0; i < white.length; i += 4)
    for (let k = 0; k < 3; k++)
      reference[k] += white[i + k] / (white.length / 4);

  return sheetMarkers.map((marker, slot) => {
    const patch = ctx.getImageData(
      (slot % 5) * 108 + 41,
      Math.floor(slot / 5) * 78 + 26,
      24,
      16,
    ).data;
    const channels: number[][] = [[], [], []];
    for (let i = 0; i < patch.length; i += 4)
      for (let k = 0; k < 3; k++) channels[k].push(patch[i + k]);
    const corrected = channels.map((values, k) =>
      Math.round(
        Math.min(
          255,
          (values.sort((a, b) => a - b)[Math.floor(values.length / 2)] * 255) /
            Math.max(80, reference[k]),
        ),
      ),
    );
    return {
      marker,
      index: offset + slot,
      sampled:
        "#" + corrected.map((v) => v.toString(16).padStart(2, "0")).join(""),
      likelyBlank: corrected.every((v) => v >= 248),
    };
  });
}

export function recordCalibration(
  palette: Palette,
  capture: CalibrationCapture,
  colors: Map<number, string>,
): Palette {
  const included = new Set(capture.markerIds);
  const captures = (palette.calibration?.captures ?? [])
    .map((previous) => ({
      ...previous,
      markerIds: previous.markerIds.filter((id) => !included.has(id)),
    }))
    .filter(({ markerIds }) => markerIds.length > 0);
  const markers = palette.markers.map((marker, index) => {
    const hex = colors.get(index)?.toLowerCase();
    return hex && hex !== marker.hex.toLowerCase()
      ? { ...marker, hex }
      : marker;
  });
  return {
    ...palette,
    markers,
    paper: capture.paper,
    verified:
      markers.every((marker, index) => marker === palette.markers[index]) &&
      capture.paper === palette.paper &&
      palette.verified,
    calibration: { captures: [...captures, capture] },
  };
}
