import { analyzeSource } from "./analysis";
import { rotateBox } from "./crop";
import { hasFaceInCrop, mapCropFaces } from "./crop-faces";
import { portraitPriority } from "./portrait";
import { loadImage } from "./samples";
import type { Box, Face, SubjectAnalysis } from "./subject-types";
import type { Project } from "./types";

// Keep only the last successful crop per source analysis. A fresh source
// analysis (including a user-requested retry) starts with an empty cache.
const recovered = new WeakMap<
  SubjectAnalysis,
  {
    image: string;
    key: string;
    faces: Face[];
  }
>();

export async function analyzeCrop(
  image: HTMLImageElement,
  rect: Box,
  rotation: number,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const source = rotation ? rotateBox(rect, -rotation) : rect;
  const w = image.width * source.width,
    h = image.height * source.height;
  // Match the local model's input limit without allocating another full photo.
  const scale = Math.min(1, 1024 / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = rotation % 180 ? height : width;
  canvas.height = rotation % 180 ? width : height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(
    image,
    source.x * image.width,
    source.y * image.height,
    w,
    h,
    -width / 2,
    -height / 2,
    width,
    height,
  );
  return analyzeSource(canvas, signal, () => {});
}

export async function recoverCropFaces(
  project: Project,
  rect: Box,
  signal: AbortSignal,
  image?: HTMLImageElement,
) {
  const { settings: s, analysis } = project;
  if (
    !analysis ||
    !project.framing ||
    project.cropReview ||
    s.mode !== "dots" ||
    s.priority !== portraitPriority ||
    s.featureStrength === 0 ||
    s.shapeDots ||
    s.shapeMask ||
    hasFaceInCrop(analysis.faces, rect, s.rotation)
  )
    return;

  const key = JSON.stringify([
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    s.rotation,
  ]);
  const cached = recovered.get(analysis);
  if (cached?.key === key && cached.image === project.image)
    return cached.faces;

  // Detection is optional. A slow or unavailable model must not block rendering.
  const retry = new AbortController();
  const cancel = () => retry.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 5000);
  try {
    const result = await analyzeCrop(
      image ?? (await loadImage(project.image)),
      rect,
      s.rotation,
      retry.signal,
    );
    retry.signal.throwIfAborted();
    const faces = mapCropFaces(result.faces, rect, s.rotation);
    if (!faces.length) return;
    recovered.set(analysis, { key, image: project.image, faces });
    return faces;
  } catch {
    signal.throwIfAborted();
    return;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}
