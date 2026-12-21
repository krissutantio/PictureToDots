import { useEffect, useMemo, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { prepareInput } from "./input";
import { artworkSVG } from "./render";
import { autoShapeFills, shapeMarkInks } from "./shape-auto-fill";
import type { Artwork, Marker, Project, Region } from "./types";

type ShapeDesign = {
  art: Artwork;
  fills: Record<number, number>;
  outline?: number;
};

type PaintTool = number | "source" | "blank";

function markerLabel(marker: Marker) {
  return marker.code ? `#${marker.code} · ${marker.name}` : marker.name;
}

export function ShapeDotsEditor({
  project,
  onClose,
  onGenerate,
  onPhotoDots,
}: {
  project: Project;
  onClose: () => void;
  onGenerate: (design: ShapeDesign) => void;
  onPhotoDots: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tools = useRef<HTMLDetailsElement>(null);
  const sourceTool = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<{ source: Project; art: Artwork }>();
  const [failure, setFailure] = useState("");
  const [selected, setSelected] = useState<number>();
  const [focused, setFocused] = useState<number>();
  const [tool, setTool] = useState<PaintTool>();
  const [feedback, setFeedback] = useState("");
  const [editedFills, setEditedFills] = useState<Record<number, number>>();
  const [outline, setOutline] = useState(project.shapeOutline);
  const savedShape = project.settings.shapeDots ? project.art : undefined;
  const art = savedShape?.shapeDots
    ? savedShape
    : draft?.source === project
      ? draft.art
      : undefined;
  const settings = {
    ...project.settings,
    shapeDots: true,
    shapeMask: undefined,
  };

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  useEffect(() => {
    if (savedShape?.shapeDots) return;
    const controller = new AbortController();
    const next: Project = {
      ...project,
      settings: { ...project.settings, shapeDots: true, shapeMask: undefined },
    };
    setFailure("");
    async function load() {
      try {
        const input = await prepareInput(next);
        const { art } = await convertArtwork(next, input, controller.signal);
        if (!controller.signal.aborted) setDraft({ source: project, art });
      } catch (error) {
        if (!controller.signal.aborted)
          setFailure(error instanceof Error ? error.message : String(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [project, savedShape]);

  const regions = art?.regions ?? [];
  const initialFills = useMemo(() => {
    if (savedShape?.shapeDots) return project.shapeFills ?? {};
    return art
      ? autoShapeFills(art, project.settings.colors, project.shapeOutline)
      : {};
  }, [
    art,
    savedShape,
    project.shapeFills,
    project.settings.colors,
    project.shapeOutline,
  ]);
  const fills = editedFills ?? initialFills;
  const preview: Project | undefined = art
    ? {
        ...project,
        settings,
        art,
        shapeFills: fills,
        shapeOutline: outline,
        edits: {},
      }
    : undefined;
  const fillable = new Set(
    art?.shapeDots?.interiors.map(({ region }) => region),
  );
  const used = new Set<number>();
  if (art?.shapeDots && preview) {
    const inkForMark = shapeMarkInks(art, preview);
    for (const mark of [
      ...art.shapeDots.contours,
      ...art.shapeDots.interiors,
    ]) {
      const ink = inkForMark(mark);
      if (ink !== undefined) used.add(ink);
    }
  }
  const exceedsBudget = used.size > settings.colors;
  const inkOptions = art?.palette.map((marker, index) => (
    <option key={marker.id} value={index}>
      {markerLabel(marker)}
    </option>
  ));

  function chooseTool(next: PaintTool) {
    const pendingShape = regions.find(({ id }) => id === selected);
    setTool(next);
    setFeedback("");
    if (tool === undefined && pendingShape && fillable.has(pendingShape.id))
      paint(pendingShape, next);
  }

  function paint(region: Region, activeTool = tool) {
    if (!art) return;
    setSelected(region.id);
    if (!fillable.has(region.id)) {
      setFeedback(
        "This shape is too small for interior dots at the current size.",
      );
      return;
    }
    if (activeTool === undefined) {
      if (tools.current) tools.current.open = true;
      sourceTool.current?.focus();
      setFeedback("Choose a marker or Leave blank for the selected shape.");
      return;
    }
    const ink = activeTool === "source" ? region.color : activeTool;
    setEditedFills((previous) => {
      const next = { ...(previous ?? initialFills) };
      if (ink === "blank") delete next[region.id];
      else next[region.id] = ink;
      return next;
    });
    setFeedback(
      ink === "blank"
        ? "Shape left blank."
        : `Shape painted with ${markerLabel(art.palette[ink])}.`,
    );
  }
  return (
    <dialog
      ref={dialog}
      className="page-size-comparison shape-dots-dialog"
      aria-labelledby="shape-dots-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="page-comparison-heading">
        <h2 id="shape-dots-title">Shape-first dots</h2>
        <button onClick={onClose}>Cancel</button>
      </div>
      <p className="hint">
        {savedShape?.shapeDots
          ? "Review your saved colors in the dotted preview."
          : "Shapes are colored automatically from your photo using your enabled markers."}{" "}
        Open Adjust colors to paint individual shapes.
      </p>
      {failure && <p role="alert">{failure}</p>}
      {!art && !failure && <p role="status">Preparing the outline…</p>}
      {art && preview && (
        <>
          <details
            ref={tools}
            className="shape-dots-tools"
            onToggle={(event) => {
              if (!event.currentTarget.open) {
                setSelected(undefined);
                setTool(undefined);
                setFeedback("");
              }
            }}
          >
            <summary>Adjust colors</summary>
            <p className="hint">
              Choose a marker or Leave blank, then select a shape in the
              outline.
            </p>
            <div className="shape-dots-controls">
              <button
                type="button"
                onClick={() => {
                  setEditedFills(autoShapeFills(art, settings.colors, outline));
                  setSelected(undefined);
                  setFeedback("Automatic colors applied.");
                }}
              >
                Use automatic colors
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditedFills({});
                  setSelected(undefined);
                  setFeedback("All shape interiors left blank.");
                }}
              >
                Clear all fills
              </button>
              <label className="field">
                Outline ink
                <select
                  value={outline ?? ""}
                  onChange={(event) =>
                    setOutline(
                      event.currentTarget.value === ""
                        ? undefined
                        : Number(event.currentTarget.value),
                    )
                  }
                >
                  <option value="">
                    {art.shapeDots?.version === 2
                      ? "Source colors"
                      : "Default dark ink"}
                  </option>
                  {inkOptions}
                </select>
              </label>
            </div>
            <div
              className="shape-dots-palette"
              role="group"
              aria-label="Shape paint tools"
            >
              <button
                type="button"
                ref={sourceTool}
                aria-pressed={tool === "source"}
                onClick={() => chooseTool("source")}
              >
                Paint with source color
              </button>
              <button
                type="button"
                aria-pressed={tool === "blank"}
                onClick={() => chooseTool("blank")}
              >
                Leave blank
              </button>
              {art.palette.map((marker, index) => (
                <button
                  type="button"
                  className="shape-dots-swatch"
                  key={marker.id}
                  aria-label={markerLabel(marker)}
                  aria-pressed={tool === index}
                  title={markerLabel(marker)}
                  data-shape-ink={index}
                  onClick={() => chooseTool(index)}
                >
                  <span
                    className="shape-dots-swatch-color"
                    aria-hidden="true"
                    style={{ backgroundColor: marker.hex }}
                  />
                  <span aria-hidden="true">{marker.code || marker.name}</span>
                </button>
              ))}
            </div>
          </details>
          <div className="shape-dots-panels">
            <figure>
              <svg
                role="group"
                aria-label="Paintable shape outline"
                aria-describedby="shape-dots-keyboard"
                viewBox={`0 0 ${art.width} ${art.height}`}
              >
                <rect width={art.width} height={art.height} fill="#fff" />
                {regions.map((region, index) => {
                  const { id, paths } = region;
                  const marker = fillable.has(id)
                    ? art.palette[fills[id]]
                    : undefined;
                  return (
                    <path
                      key={id}
                      d={paths.join(" ")}
                      data-shape-region={id}
                      role="button"
                      tabIndex={id === (focused ?? regions[0]?.id) ? 0 : -1}
                      aria-label={`Shape ${index + 1}, ${marker ? markerLabel(marker) : "blank"}`}
                      fill={marker?.hex ?? "#fff"}
                      fillRule="evenodd"
                      stroke={id === selected ? "#23785e" : "#4b5952"}
                      strokeWidth={id === selected ? 2 : 1}
                      vectorEffect="non-scaling-stroke"
                      onClick={() => paint(region)}
                      onFocus={() => setFocused(id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          if (!event.repeat) paint(region);
                        }
                        const shape = event.currentTarget;
                        const next =
                          event.key === "ArrowRight" ||
                          event.key === "ArrowDown"
                            ? shape.nextElementSibling
                            : event.key === "ArrowLeft" ||
                                event.key === "ArrowUp"
                              ? shape.previousElementSibling
                              : undefined;
                        if (next instanceof SVGPathElement) {
                          event.preventDefault();
                          next.focus();
                        }
                      }}
                    />
                  );
                })}
              </svg>
              <figcaption>Outline</figcaption>
              <span hidden id="shape-dots-keyboard">
                Use arrow keys to move between shapes and Enter or Space to
                paint.
              </span>
            </figure>
            <figure>
              <div
                role="img"
                aria-label="Colored shape-first dot preview"
                className="page-comparison-art"
                dangerouslySetInnerHTML={{ __html: artworkSVG(preview, true) }}
              />
              <figcaption>Dotted preview</figcaption>
            </figure>
          </div>
          <p className="hint shape-dots-feedback" role="status">
            {feedback}
          </p>
          <p role="status">
            {used.size} of {settings.colors} inks used
            {exceedsBudget
              ? ". Leave a region blank or reuse an ink before generating."
              : ""}
          </p>
        </>
      )}
      <p className="hint">
        Generating replaces any manual dot recoloring. Undo restores the
        previous artwork.
      </p>
      <div className="page-comparison-actions">
        {savedShape?.shapeDots && (
          <button onClick={onPhotoDots}>Return to photo dots</button>
        )}
        <button
          className="primary"
          disabled={!used.size || exceedsBudget}
          onClick={() => art && onGenerate({ art, fills, outline })}
        >
          Generate shape-first dots
        </button>
      </div>
    </dialog>
  );
}
