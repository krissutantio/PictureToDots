import { useEffect, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { clamp, cropPoint } from "./crop";
import { prepareInput } from "./input";
import { geometry } from "./processing";
import { artworkSVG } from "./render";
import type { Box } from "./subject-types";
import type { Project } from "./types";
import "./brush-comparison.css";

// A brush point is attached to the unrotated source. Use one viewport for
// both proofs, so a change in dot placement never shifts the comparison.
function strokeDetail(project: Project, rect: Box): Box | undefined {
  const stroke = project.importanceStrokes?.at(-1);
  const { art, settings } = project;
  if (!art || !stroke?.points.length) return;
  const g = geometry(settings, art.width, art.height);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const point of stroke.points) {
    const { x, y } = cropPoint(point, rect, settings.rotation);
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const w = art.width * g.pitch,
    h = art.height * g.pitch;
  const radius = stroke.radius * Math.min(w / rect.width, h / rect.height);
  if (
    x0 * w > w + radius ||
    x1 * w < -radius ||
    y0 * h > h + radius ||
    y1 * h < -radius
  )
    return;
  const left = clamp(x0) * w,
    right = clamp(x1) * w,
    top = clamp(y0) * h,
    bottom = clamp(y1) * h;
  const pad = radius + g.pitch * 2;
  const minSize = Math.min(g.width, g.height) / 3;
  const width = Math.min(g.width, Math.max(minSize, right - left + 2 * pad));
  const height = Math.min(g.height, Math.max(minSize, bottom - top + 2 * pad));
  return {
    x: clamp(g.left + (left + right - width) / 2, 0, g.width - width),
    y: clamp(g.top + (top + bottom - height) / 2, 0, g.height - height),
    width,
    height,
  };
}

type Result = { source: Project } & (
  { before: Project; detail?: Box } | { failed: true }
);

export function BrushComparison({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result>();
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function compare() {
      try {
        // Manual ink IDs may no longer correspond after a fresh conversion.
        const draft: Project = {
          ...project,
          art: undefined,
          importanceStrokes: [],
          edits: {},
        };
        const input = await prepareInput(draft);
        if (signal.aborted) return;
        const { art } = await convertArtwork(draft, input, signal);
        if (!signal.aborted)
          setResult({
            source: project,
            before: { ...draft, art },
            detail: strokeDetail(project, input.rect),
          });
      } catch {
        if (!signal.aborted) setResult({ source: project, failed: true });
      }
    }
    void compare();
    return () => controller.abort();
  }, [project]);

  const current = result?.source === project ? result : undefined;
  function close() {
    dialog.current?.close();
    onClose();
  }
  return (
    <dialog
      ref={dialog}
      className="brush-comparison"
      aria-labelledby="brush-comparison-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="brush-comparison-body">
        <h2 id="brush-comparison-title">Brush comparison</h2>
        {!current ? (
          <p role="status">Preparing the same crop without brush strokes…</p>
        ) : "failed" in current ? (
          <p role="alert">
            The comparison couldn’t load. Close it and try again. Your edits are
            safe.
          </p>
        ) : (
          <>
            <p>
              Before shows the same crop without brush strokes. After shows your
              current artwork.
            </p>
            {Object.keys(project.edits).length > 0 && (
              <p>Only After includes your manual color edits.</p>
            )}
            {current.detail && (
              <div
                className="brush-comparison-views"
                role="group"
                aria-label="Comparison view"
              >
                <button aria-pressed={!zoom} onClick={() => setZoom(false)}>
                  Whole page
                </button>
                <button aria-pressed={zoom} onClick={() => setZoom(true)}>
                  Last stroke detail
                </button>
              </div>
            )}
            <div className="brush-comparison-pages">
              {[current.before, project].map((p, i) => {
                const name = i === 0 ? "Before" : "After";
                return (
                  <figure key={name}>
                    <figcaption>{name}</figcaption>
                    <div
                      role="img"
                      aria-label={name + " colored page"}
                      dangerouslySetInnerHTML={{
                        __html: artworkSVG(
                          p,
                          true,
                          false,
                          undefined,
                          zoom ? current.detail : undefined,
                        ),
                      }}
                    />
                  </figure>
                );
              })}
            </div>
          </>
        )}
      </div>
      <div className="brush-comparison-actions">
        <button className="primary" onClick={close}>
          Close comparison
        </button>
      </div>
    </dialog>
  );
}
