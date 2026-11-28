import { useEffect, useMemo, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { rotateBox } from "./crop";
import {
  boxOverlap,
  matchOriginalFaceAnchors,
  maxFaceAnchors,
  overlapsFaceAnchor,
} from "./face-treatment";
import { prepareInput } from "./input";
import { artworkSVG } from "./render";
import type { Box, Face } from "./subject-types";
import type { Artwork, Project } from "./types";

type Crop = { image: string; width: number; height: number; rect: Box };

export function FaceTreatmentEditor({
  project,
  currentReady,
  onClose,
  onApply,
}: {
  project: Project;
  currentReady: boolean;
  onClose: () => void;
  onApply: (anchors: Box[], art: Artwork) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [crop, setCrop] = useState<{ project: Project; value: Crop }>();
  const [selections, setSelections] = useState<{
    project: Project;
    values: Map<Face, boolean>;
  }>();
  const [proof, setProof] = useState<{ anchors: Box[]; art: Artwork }>();
  const [cropError, setCropError] = useState("");
  const [previewError, setPreviewError] = useState<{
    anchors: Box[];
    message: string;
  }>();

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  useEffect(() => {
    let active = true;
    prepareInput(project)
      .then(({ data, inputWidth: width, inputHeight: height, rect }) => {
        if (!active) return;
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas
          .getContext("2d")!
          .putImageData(
            new ImageData(new Uint8ClampedArray(data), width, height),
            0,
            0,
          );
        setCrop({
          project,
          value: { image: canvas.toDataURL(), width, height, rect },
        });
      })
      .catch((error: unknown) => {
        if (active)
          setCropError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      active = false;
    };
  }, [project]);

  const source = crop?.project === project ? crop.value : undefined;
  const faces = useMemo(
    () =>
      [...(project.analysis?.faces ?? [])].sort(
        (a, b) => a.box.y - b.box.y || a.box.x - b.box.x,
      ),
    [project.analysis],
  );
  const initials = useMemo(
    () => matchOriginalFaceAnchors(faces, project.originalFaceAnchors),
    [faces, project.originalFaceAnchors],
  );
  const choices =
    selections?.project === project ? selections.values : undefined;
  const anchors = useMemo(() => {
    if (!choices?.size) return undefined;
    const active = [...choices.keys()];
    const remaining = (project.originalFaceAnchors ?? []).filter(
      (anchor) =>
        !active.some((face) => overlapsFaceAnchor(anchor, face.box)) ||
        [...initials].some(
          ([face, initial]) => initial === anchor && !choices.has(face),
        ),
    );
    for (const face of active) if (choices.get(face)) remaining.push(face.box);
    return remaining;
  }, [choices, initials, project.originalFaceAnchors]);
  const matches = useMemo(
    () => (anchors ? matchOriginalFaceAnchors(faces, anchors) : initials),
    [anchors, faces, initials],
  );
  const invalid = Boolean(
    anchors &&
    (anchors.length > maxFaceAnchors ||
      [...(choices ?? [])].some(
        ([face, original]) => matches.has(face) !== original,
      )),
  );

  useEffect(() => {
    if (!anchors || invalid || !currentReady) return;
    const controller = new AbortController();
    const next: Project = {
      ...project,
      originalFaceAnchors: anchors.length ? anchors : undefined,
      edits: {},
    };
    const timer = window.setTimeout(async () => {
      try {
        const input = await prepareInput(next);
        const { art } = await convertArtwork(next, input, controller.signal);
        if (!controller.signal.aborted) setProof({ anchors, art });
      } catch (error) {
        if (!controller.signal.aborted)
          setPreviewError({
            anchors,
            message: error instanceof Error ? error.message : String(error),
          });
      }
    }, 140);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [anchors, invalid, currentReady, project]);

  const visible = source
    ? faces.flatMap((face, index) => {
        const box = rotateBox(face.box, project.settings.rotation);
        if (boxOverlap(box, source.rect) <= 0) return [];
        const x = Math.max(
          0,
          ((box.x - source.rect.x) / source.rect.width) * source.width,
        );
        const y = Math.max(
          0,
          ((box.y - source.rect.y) / source.rect.height) * source.height,
        );
        return [
          {
            face,
            label: `Face ${index + 1}`,
            x,
            y,
            width:
              Math.min(
                source.width,
                ((box.x + box.width - source.rect.x) / source.rect.width) *
                  source.width,
              ) - x,
            height:
              Math.min(
                source.height,
                ((box.y + box.height - source.rect.y) / source.rect.height) *
                  source.height,
              ) - y,
          },
        ];
      })
    : [];
  const ready =
    currentReady && anchors && proof?.anchors === anchors && !invalid
      ? proof
      : undefined;
  const missingAnchors =
    (project.originalFaceAnchors?.length ?? 0) - initials.size;
  function close() {
    dialog.current?.close();
    onClose();
  }
  return (
    <dialog
      className="page-size-comparison face-treatment-dialog"
      ref={dialog}
      aria-labelledby="face-treatment-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="page-comparison-heading">
        <h2 id="face-treatment-title">Face treatments</h2>
        <button onClick={close}>Close face treatments</button>
      </div>
      <p className="hint">
        Softened reduces small facial details. Original keeps the sampled face
        tones for conversion with your current inks.
      </p>
      {cropError && <p role="alert">{cropError}</p>}
      {!source && !cropError && <p role="status">Preparing the source crop…</p>}
      {source && (
        <div className="face-treatment-controls">
          <svg
            className="face-treatment-source"
            role="img"
            aria-label="Source crop with numbered detected faces"
            viewBox={`0 0 ${source.width} ${source.height}`}
          >
            <image
              href={source.image}
              width={source.width}
              height={source.height}
            />
            {visible.map(({ label, x, y, width, height }) => (
              <g key={label}>
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  fill="none"
                  stroke="white"
                  strokeWidth="3"
                />
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  fill="none"
                  stroke="#28443a"
                  strokeWidth="1"
                />
                <text
                  x={x + 2}
                  y={Math.max(11, y + 11)}
                  stroke="white"
                  strokeWidth="2"
                  paintOrder="stroke"
                  fill="#1c332b"
                  fontSize="10"
                >
                  {label}
                </text>
              </g>
            ))}
          </svg>
          <div>
            {!visible.length && (
              <p>
                {faces.length
                  ? "No detected faces are inside this crop."
                  : "No faces were detected in this photo."}
              </p>
            )}
            {visible.map(({ face, label }) => (
              <label key={label} className="field">
                {label} treatment
                <select
                  value={
                    (choices?.get(face) ?? initials.has(face))
                      ? "Original"
                      : "Softened"
                  }
                  onChange={(event) => {
                    const original = event.target.value === "Original";
                    const next = new Map(choices);
                    if (original === initials.has(face)) next.delete(face);
                    else next.set(face, original);
                    setSelections({ project, values: next });
                  }}
                >
                  <option>Softened</option>
                  <option>Original</option>
                </select>
              </label>
            ))}
            {missingAnchors > 0 && (
              <p className="hint">
                Some saved choices are waiting for an unambiguous face match.
              </p>
            )}
            {invalid && (
              <p role="alert">
                Could not match these choices to the detected faces. Review the
                selected faces.
              </p>
            )}
          </div>
        </div>
      )}
      {source && visible.length > 0 && project.art && currentReady && (
        <div className="page-comparison-grid face-treatment-previews">
          <figure>
            <div
              className="page-comparison-art"
              role="img"
              aria-label="Current face treatments"
              dangerouslySetInnerHTML={{ __html: artworkSVG(project, true) }}
            />
            <figcaption>Current artwork</figcaption>
          </figure>
          <figure>
            {ready ? (
              <div
                className="page-comparison-art"
                role="img"
                aria-label="Preview face treatments"
                dangerouslySetInnerHTML={{
                  __html: artworkSVG(
                    { ...project, art: ready.art, edits: {} },
                    true,
                  ),
                }}
              />
            ) : previewError && previewError.anchors === anchors ? (
              <p role="alert">{previewError.message}</p>
            ) : anchors && !invalid ? (
              <p role="status">Preparing face treatment preview…</p>
            ) : (
              <p className="hint">
                Choose a face treatment to see the preview.
              </p>
            )}
            <figcaption>Preview</figcaption>
          </figure>
        </div>
      )}
      <p className="hint">
        Applying resets manual dot recoloring. Undo restores the previous
        artwork and colors.
      </p>
      <div className="page-comparison-actions">
        <button
          className="primary"
          disabled={!ready}
          onClick={() => {
            if (!ready) return;
            dialog.current?.close();
            onApply(ready.anchors, ready.art);
          }}
        >
          Apply face treatments
        </button>
      </div>
    </dialog>
  );
}
