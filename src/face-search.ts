import { rotateBox } from "./crop";
import { hasFaceInCrop, mapCropFaces } from "./crop-faces";
import { analyzeCrop, recoverCropFaces } from "./crop-recovery";
import type { prepareInput } from "./input";
import { portraitEyeSpacing } from "./portrait";
import { savedPortraitFaces } from "./portrait-faces";
import { loadImage } from "./samples";
import type { Box, Face } from "./subject-types";
import type { Project } from "./types";

type Input = Awaited<ReturnType<typeof prepareInput>>;
const faceLimit = 5;

// Express each measurement in the accepted crop, independent of which tile
// detected it. Eye spacing is measured in the renderer's prepared pixels.
function measure(face: Face, input: Input, rotation: number) {
  const { rect } = input;
  const box = rotation ? rotateBox(face.box, rotation) : face.box;
  const width = box.width / rect.width;
  const height = box.height / rect.height;
  return {
    face,
    width,
    height,
    x: (box.x - rect.x) / rect.width + width / 2,
    y: (box.y - rect.y) / rect.height + height / 2,
    eyes: portraitEyeSpacing(
      face,
      rect,
      rotation,
      input.inputWidth,
      input.inputHeight,
    ),
  };
}

type Measurement = ReturnType<typeof measure>;

function overlaps(a: Measurement, b: Measurement) {
  return (
    Math.abs(a.x - b.x) < 0.42 * (a.width + b.width) &&
    Math.abs(a.y - b.y) < 0.42 * (a.height + b.height)
  );
}

function confirmationTile(rect: Box, candidate: Measurement): Box {
  const size = Math.min(1, Math.max(candidate.width, candidate.height) * 3.25);
  const offset = (center: number) =>
    Math.max(0, Math.min(1 - size, center - size / 2));
  return {
    x: rect.x + rect.width * offset(candidate.x),
    y: rect.y + rect.height * offset(candidate.y),
    width: rect.width * size,
    height: rect.height * size,
  };
}

function confirms(candidate: Measurement, second: Measurement) {
  const ratio = second.eyes / candidate.eyes;
  return (
    Math.abs(second.x - candidate.x) < 0.3 * candidate.width &&
    Math.abs(second.y - candidate.y) < 0.3 * candidate.height &&
    ratio > 0.65 &&
    ratio < 1.5
  );
}

export async function findAdditionalFaces(
  project: Project,
  input: Input,
  signal: AbortSignal,
  onProgress: (label: string) => void,
): Promise<{ faces: Face[]; added: number }> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 30000);
  try {
    return await search(project, input, controller.signal, onProgress);
  } catch (error) {
    signal.throwIfAborted();
    if (controller.signal.aborted)
      throw Error("Face search timed out. Try a tighter crop.");
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

async function search(
  project: Project,
  input: Input,
  signal: AbortSignal,
  onProgress: (label: string) => void,
) {
  const { rect } = input;
  const { rotation } = project.settings;
  const image = await loadImage(project.image);
  signal.throwIfAborted();
  const original =
    savedPortraitFaces(project, rect) ??
    (await recoverCropFaces(project, rect, signal, image)) ??
    project.analysis?.faces ??
    [];
  signal.throwIfAborted();
  if (original.length >= faceLimit) return { faces: original, added: 0 };

  // Preserve existing landmark sets. Favor complete faces furthest from
  // tile edges when the overlapping windows detect the same person.
  const hits: { candidate: Measurement; margin: number }[] = [];
  let completed = 0,
    available = false;
  const size = 0.46;
  for (const u of [0, 0.5, 1])
    for (const v of [0, 0.5, 1]) {
      onProgress("Searching area " + ++completed + " of 9…");
      const tile = {
        x: rect.x + u * (1 - size) * rect.width,
        y: rect.y + v * (1 - size) * rect.height,
        width: rect.width * size,
        height: rect.height * size,
      };
      const result = await analyzeCrop(image, tile, rotation, signal);
      signal.throwIfAborted();
      if (result.modelStatus === "ready") available = true;
      for (const face of result.faces) {
        const b = face.box;
        const margin = Math.min(
          b.x,
          b.y,
          1 - b.x - b.width,
          1 - b.y - b.height,
        );
        if (margin < 0.015) continue;
        const mapped = mapCropFaces([face], tile, rotation)[0];
        if (!mapped || !hasFaceInCrop([mapped], rect, rotation)) continue;
        const candidate = measure(mapped, input, rotation);
        if (candidate.eyes >= 4) hits.push({ candidate, margin });
      }
    }
  if (!available)
    throw Error(
      "The local face search was inconclusive. Try a different crop.",
    );
  const known = original.map((face) => measure(face, input, rotation));
  const proposed: Measurement[] = [];
  hits.sort((a, b) => b.margin - a.margin);
  for (const { candidate } of hits) {
    if (known.some((other) => overlaps(other, candidate))) continue;
    proposed.push(candidate);
    known.push(candidate);
    if (known.length === faceLimit) break;
  }

  // Recheck at a second scale. Keep the first measured geometry only if
  // the center and eye separation agree, never average or invent landmarks.
  const faces = [...original];
  for (const [index, candidate] of proposed.entries()) {
    onProgress(
      "Verifying face " + (index + 1) + " of " + proposed.length + "…",
    );
    const tile = confirmationTile(rect, candidate);
    const result = await analyzeCrop(image, tile, rotation, signal);
    signal.throwIfAborted();
    if (
      mapCropFaces(result.faces, tile, rotation).some((face) =>
        confirms(candidate, measure(face, input, rotation)),
      )
    )
      faces.push(candidate.face);
  }
  return { faces, added: faces.length - original.length };
}
