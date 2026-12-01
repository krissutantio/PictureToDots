import { useEffect, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { prepareInput } from "./input";
import { geometry, printWarnings } from "./processing";
import { rotatePoint } from "./crop";
import { artworkPDF } from "./export";
import { dotMarks } from "./dots";
import { artworkSVG, download } from "./render";
import type { Box } from "./subject-types";
import type { Artwork, Project } from "./types";

type PaperSize = { width: number; height: number };
type Input = Awaited<ReturnType<typeof prepareInput>>;
type DotProject = Project & { art: Artwork };
type Comparison = {
  source: Project;
  current: DotProject;
  resized: DotProject;
  resizedRect: Box;
  resizedCrop: string;
  currentRect: Box;
  currentCrop: string;
};

function cropImage(input: Input) {
  const canvas = document.createElement("canvas");
  canvas.width = input.inputWidth;
  canvas.height = input.inputHeight;
  canvas
    .getContext("2d")!
    .putImageData(
      new ImageData(
        new Uint8ClampedArray(input.data),
        canvas.width,
        canvas.height,
      ),
      0,
      0,
    );
  return canvas.toDataURL();
}

const sizeLabel = ({ width, height }: PaperSize) => `${width} × ${height} in`;
const detailSize = 144;

function sharedDetailCenter(project: Project, current: Box, resized: Box) {
  const left = Math.max(current.x, resized.x);
  const right = Math.min(current.x + current.width, resized.x + resized.width);
  const top = Math.max(current.y, resized.y);
  const bottom = Math.min(
    current.y + current.height,
    resized.y + resized.height,
  );
  const face = project.analysis?.faces[0]?.box;
  if (face) {
    const center = rotatePoint(
      { x: face.x + face.width / 2, y: face.y + face.height / 2 },
      project.settings.rotation,
    );
    if (
      center.x >= left &&
      center.x <= right &&
      center.y >= top &&
      center.y <= bottom
    )
      return center;
  }
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

export function PageSizeComparison({
  project,
  size,
  currentReady,
  cached,
  reuseCachedEdits,
  onApply,
  onClose,
}: {
  project: Project;
  size: PaperSize;
  currentReady: boolean;
  cached?: { art: Artwork; edits: Project["edits"] };
  reuseCachedEdits: boolean;
  onApply: () => void;
  onClose: () => void;
}) {
  const [result, setResult] = useState<Comparison>();
  const [failure, setFailure] = useState<{
    source: Project;
    message: string;
  }>();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const liveResult = useRef<Comparison>(undefined);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  function close() {
    dialog.current?.close();
    onClose();
  }

  useEffect(() => {
    if (!currentReady || !project.art) return;
    const current = { ...project, art: project.art };
    const controller = new AbortController();
    const draft = {
      ...project,
      settings: { ...project.settings, width: size.width, height: size.height },
      edits: reuseCachedEdits && cached ? cached.edits : {},
      shapeFills: undefined,
      shapeOutline: undefined,
      art: undefined,
    };
    async function prepare() {
      try {
        const [currentInput, resizedInput] = await Promise.all([
          prepareInput(project),
          prepareInput(draft),
        ]);
        if (controller.signal.aborted) return;
        const currentCrop = cropImage(currentInput);
        const resizedCrop = cropImage(resizedInput);
        const art =
          cached?.art ??
          (await convertArtwork(draft, resizedInput, controller.signal)).art;
        if (!controller.signal.aborted)
          setResult({
            source: project,
            current,
            resized: { ...draft, art },
            currentRect: currentInput.rect,
            resizedRect: resizedInput.rect,
            currentCrop,
            resizedCrop,
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setFailure({
            source: project,
            message: error instanceof Error ? error.message : String(error),
          });
      }
    }
    void prepare();
    return () => controller.abort();
  }, [
    project,
    size.width,
    size.height,
    currentReady,
    cached,
    reuseCachedEdits,
  ]);

  const comparison =
    currentReady &&
    result?.source === project &&
    result.resized.settings.width === size.width &&
    result.resized.settings.height === size.height
      ? result
      : undefined;
  const center = comparison
    ? sharedDetailCenter(
        project,
        comparison.currentRect,
        comparison.resizedRect,
      )
    : undefined;
  const pages = comparison
    ? [
        {
          project: comparison.current,
          image: comparison.currentCrop,
          rect: comparison.currentRect,
          name: "Current",
          id: "current",
        },
        {
          project: comparison.resized,
          image: comparison.resizedCrop,
          rect: comparison.resizedRect,
          name: "Preview",
          id: "preview",
        },
      ]
    : [];
  const printBlocked = pages.some(
    ({ project }) => printWarnings(project.settings, project.art).length,
  );
  useEffect(() => {
    liveResult.current = comparison;
  }, [comparison]);
  async function exportProof() {
    if (!comparison || printBlocked || exporting) return;
    setExportError("");
    setExporting(true);
    try {
      const proof = await artworkPDF(
        pages.map(({ project, name }) => ({
          ...project,
          title: `${name} ${sizeLabel(project.settings)} - ${project.title}`,
        })),
        false,
        false,
        false,
        true,
      );
      if (dialog.current?.open && liveResult.current === comparison)
        download(proof, "page-size-comparison.pdf", "application/pdf");
    } catch (error) {
      if (dialog.current?.open && liveResult.current === comparison)
        setExportError(error instanceof Error ? error.message : String(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="page-size-comparison"
      aria-labelledby="page-size-comparison-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="page-comparison-heading">
        <h2 id="page-size-comparison-title">Compare page sizes</h2>
        <button onClick={close}>Close comparison</button>
      </div>
      <p className="hint">
        Preview the crop and dots produced by a page-size change. Both sizes use
        your current grid columns, palette and dot limits.
      </p>
      {failure?.source === project ? (
        <p role="alert">Could not prepare the comparison. {failure.message}</p>
      ) : !comparison || !center ? (
        <p role="status">Preparing the {sizeLabel(size)} preview…</p>
      ) : (
        <>
          <div className="page-comparison-grid">
            {pages.map(({ project, image, rect, name, id }) => {
              const { art, settings } = project;
              const g = geometry(settings, art.width, art.height);
              const dots = dotMarks(art, settings, g, project).filter(
                (mark) =>
                  (project.edits[mark.id] ??
                    project.edits[mark.cell] ??
                    mark.color ??
                    art.assignments[mark.cell]) >= 0,
              ).length;
              const viewport = {
                x:
                  g.left +
                  ((center.x - rect.x) / rect.width) * art.width * g.pitch -
                  detailSize / 2,
                y:
                  g.top +
                  ((center.y - rect.y) / rect.height) * art.height * g.pitch -
                  detailSize / 2,
                width: detailSize,
                height: detailSize,
              };
              return (
                <article key={id} className="page-comparison-card">
                  <h3>
                    {name} · {sizeLabel(settings)}
                  </h3>
                  <output data-testid={`page-size-${id}-count`}>
                    {dots.toLocaleString()} dots
                  </output>
                  <div className="page-comparison-overview">
                    <figure>
                      <img src={image} alt={`${name} source crop`} />
                      <figcaption>Source crop</figcaption>
                    </figure>
                    <figure>
                      <div
                        className="page-comparison-art"
                        role="img"
                        aria-label={`${name} colored page`}
                        dangerouslySetInnerHTML={{
                          __html: artworkSVG(project, true),
                        }}
                      />
                      <figcaption>Colored page</figcaption>
                    </figure>
                  </div>
                  <figure className="page-comparison-detail">
                    <div
                      className="page-comparison-art"
                      role="img"
                      aria-label={`${name} 2 × 2 inch detail`}
                      dangerouslySetInnerHTML={{
                        __html: artworkSVG(
                          project,
                          true,
                          false,
                          undefined,
                          viewport,
                        ),
                      }}
                    />
                    <figcaption>Same-scale detail · 2 × 2 in</figcaption>
                  </figure>
                </article>
              );
            })}
          </div>
          {printBlocked ? (
            <p className="hint">
              At least one page falls outside your print limits. Review the dot
              limits before downloading a comparison.
            </p>
          ) : (
            <p className="hint">
              Print the PDF at 100% on paper that fits each page. The scale line
              should measure 1 in (25.4 mm).
            </p>
          )}
          <p className="hint">
            {project.settings.shapeDots
              ? "A new size rebuilds the outline. Choose region and outline inks again in the shape editor."
              : reuseCachedEdits && cached && Object.keys(cached.edits).length
                ? "Applying this size can reframe the photo and restores the previous dot colors saved for that size."
                : "Applying a new size can reframe the photo and clears manual dot recoloring."}
          </p>
        </>
      )}
      {exportError && <p role="alert">{exportError}</p>}
      <div className="page-comparison-actions">
        <button
          disabled={!comparison || printBlocked || exporting}
          onClick={() => void exportProof()}
        >
          Download actual-size comparison PDF
        </button>
        <button
          className="primary"
          disabled={!comparison || exporting}
          onClick={() => {
            dialog.current?.close();
            onApply();
          }}
        >
          Use {sizeLabel(size)}
        </button>
      </div>
    </dialog>
  );
}
