import type { Settings } from "./types";
import { portraitPriority } from "./portrait";

export function supportsPreserveWhites(s: Settings) {
  return (
    s.mode === "dots" &&
    !s.shapeDots &&
    !s.shapeMask &&
    s.priority === portraitPriority &&
    s.dotLayout === "adaptive" &&
    s.dotLayoutVersion === 3
  );
}
