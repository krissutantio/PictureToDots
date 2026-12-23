import { portraitPriority } from "./portrait";
import type { Box } from "./subject-types";
import type { Project } from "./types";

// An approved search belongs to one view of one photograph. The input rect
// also accounts for page aspect ratio and white margins outside the image.
export function savedPortraitFaces(project: Project, rect: Box) {
  const { portraitFaces: saved, settings } = project;
  if (
    !saved ||
    !project.analysis ||
    project.cropReview ||
    settings.mode !== "dots" ||
    settings.priority !== portraitPriority ||
    settings.shapeDots ||
    settings.shapeMask ||
    saved.rotation !== settings.rotation ||
    saved.rect.x !== rect.x ||
    saved.rect.y !== rect.y ||
    saved.rect.width !== rect.width ||
    saved.rect.height !== rect.height
  )
    return;
  return saved.faces;
}
