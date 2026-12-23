import type { prepareInput } from "./input";
import type { Artwork, Project } from "./types";
import { savedPortraitFaces } from "./portrait-faces";
import { recoverCropFaces } from "./crop-recovery";

export async function convertArtwork(
  project: Project,
  input: Awaited<ReturnType<typeof prepareInput>>,
  signal: AbortSignal,
  compare = false,
): Promise<{ art: Artwork; comparisons?: Record<string, Artwork> }> {
  const cropFaces =
    savedPortraitFaces(project, input.rect) ??
    (await recoverCropFaces(project, input.rect, signal));
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Conversion canceled", "AbortError"));
      return;
    }
    const worker = new Worker(
      new URL("./processor.worker.ts", import.meta.url),
      {
        type: "module",
      },
    );
    const cleanup = () => {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    };
    const abort = () => {
      cleanup();
      reject(new DOMException("Conversion canceled", "AbortError"));
    };
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => {
      cleanup();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = ({ message }) => {
      cleanup();
      reject(new Error(message));
    };
    try {
      worker.postMessage(
        {
          ...input,
          settings: project.settings,
          markers: project.palette.markers,
          analysis: project.analysis,
          cropFaces,
          strokes: project.importanceStrokes || [],
          originalFaceAnchors: project.originalFaceAnchors,
          compare,
        },
        [input.data.buffer, input.baselineData.buffer],
      );
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
