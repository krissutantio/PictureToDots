import { useEffect, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { clamp, rotateBox } from "./crop";
import { dotMarks } from "./dots";
import { findAdditionalFaces } from "./face-search";
import { prepareInput } from "./input";
import { geometry } from "./processing";
import { artworkSVG } from "./render";
import type { Box } from "./subject-types";
import type { Project } from "./types";
import "./additional-faces.css";

type Result = { source: Project } & (
  | { kind: "none" | "limit" | "failed"; message: string }
  | { kind: "preview"; enhanced: Project; details: Box[] }
);

// Use the same page coordinates in both proofs, even when dot placement changes.
function faceDetail(project: Project, rect: Box, face: Box): Box {
  const art = project.art!;
  const g = geometry(project.settings, art.width, art.height);
  const box = rotateBox(face, project.settings.rotation);
  const sx = (art.width * g.pitch) / rect.width;
  const sy = (art.height * g.pitch) / rect.height;
  const side = Math.min(
    g.width,
    g.height,
    Math.max(box.width * sx, box.height * sy) * 2,
  );
  return {
    x: clamp(
      g.left + (box.x + box.width / 2 - rect.x) * sx - side / 2,
      0,
      g.width - side,
    ),
    y: clamp(
      g.top + (box.y + box.height / 2 - rect.y) * sy - side / 2,
      0,
      g.height - side,
    ),
    width: side,
    height: side,
  };
}

function PageProof({
  project,
  name,
  detail,
}: {
  project: Project;
  name: string;
  detail?: Box;
}) {
  const { art, settings, edits } = project;
  if (!art) return null;
  const g = geometry(settings, art.width, art.height);
  const inks = dotMarks(art, settings, g, project)
    .map(
      (mark) =>
        edits[mark.id] ??
        edits[mark.cell] ??
        mark.color ??
        art.assignments[mark.cell],
    )
    .filter((index) => index >= 0);
  const markers = new Set(inks).size;
  return (
    <figure>
      <figcaption>
        <strong>{name}</strong>
        <span>
          {inks.length.toLocaleString()} dots · {markers}{" "}
          {markers === 1 ? "marker" : "markers"}
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={name + " colored page"}
        dangerouslySetInnerHTML={{
          __html: artworkSVG(project, true, false, undefined, detail),
        }}
      />
    </figure>
  );
}

export function AdditionalFaces({
  project,
  onClose,
  onApply,
}: {
  project: Project;
  onClose: () => void;
  onApply: (next: Project) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [progress, setProgress] = useState("Preparing the accepted crop…");
  const [result, setResult] = useState<Result>();
  const [view, setView] = useState(0);

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const report = (message: string) => {
      if (!signal.aborted) setProgress(message);
    };
    async function search() {
      setView(0);
      setResult(undefined);
      report("Preparing the accepted crop…");
      try {
        const input = await prepareInput(project);
        if (signal.aborted) return;
        const { faces, added } = await findAdditionalFaces(
          project,
          input,
          signal,
          report,
        );
        if (signal.aborted) return;
        if (!added) {
          const atLimit = faces.length >= 5;
          setResult({
            source: project,
            kind: atLimit ? "limit" : "none",
            message: atLimit
              ? "This page has reached the five-face limit."
              : "No additional faces found.",
          });
          return;
        }
        report("Preparing the enhanced preview…");
        const draft: Project = {
          ...project,
          portraitFaces: {
            faces,
            rect: input.rect,
            rotation: project.settings.rotation,
          },
          art: undefined,
          edits: {},
        };
        const { art } = await convertArtwork(draft, input, signal);
        if (signal.aborted) return;
        const details = faces
          .slice(-added)
          .map((f) => faceDetail(project, input.rect, f.box))
          .sort((a, b) => a.x - b.x);
        setResult({
          source: project,
          kind: "preview",
          enhanced: { ...draft, art },
          details,
        });
      } catch (error) {
        if (!signal.aborted)
          setResult({
            source: project,
            kind: "failed",
            message:
              error instanceof Error
                ? error.message
                : "The face search could not finish.",
          });
      }
    }
    void search();
    return () => controller.abort();
  }, [project]);

  const current = result?.source === project ? result : undefined;
  const preview = current?.kind === "preview" ? current : undefined;
  const count = preview?.details.length ?? 0;
  function close() {
    dialog.current?.close();
    onClose();
  }
  return (
    <dialog
      ref={dialog}
      className="additional-faces"
      aria-labelledby="additional-faces-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="face-search-body">
        <h2 id="additional-faces-title">Find additional faces</h2>
        {!current ? (
          <>
            <p role="status">{progress}</p>
            <progress aria-label="Searching the crop" />
            <p>
              Your photo stays on this device. You can cancel without changing
              your artwork.
            </p>
          </>
        ) : current.kind === "preview" ? (
          <>
            <p role="status">
              {count} additional {count === 1 ? "face" : "faces"} found. Check
              each detail before applying.
            </p>
            <div
              role="group"
              aria-label="Compare details"
              className="face-search-views"
            >
              {[
                "Whole page",
                ...current.details.map((_, i) => "Face " + (i + 1)),
              ].map((label, index) => (
                <button
                  key={label}
                  aria-pressed={view === index}
                  onClick={() => setView(index)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="face-search-grid">
              <PageProof
                project={project}
                name="Current"
                detail={current.details[view - 1]}
              />
              <PageProof
                project={current.enhanced}
                name="Enhanced"
                detail={current.details[view - 1]}
              />
            </div>
            <p>
              Using the enhanced version clears manual dot colors. Undo restores
              your current artwork and edits.
            </p>
          </>
        ) : (
          <>
            <p role={current.kind === "failed" ? "alert" : "status"}>
              {current.message}
            </p>
            <p>
              Your artwork is unchanged.
              {current.kind === "none" &&
                " Try a closer crop if a face is hard to see."}
            </p>
          </>
        )}
      </div>
      <div className="face-search-actions">
        <button onClick={close}>
          {current ? "Keep current" : "Cancel search"}
        </button>
        {preview && (
          <button
            className="primary"
            onClick={() => {
              dialog.current?.close();
              onApply(preview.enhanced);
            }}
          >
            Use enhanced
          </button>
        )}
      </div>
    </dialog>
  );
}
