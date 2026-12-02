import { useEffect, useRef, useState } from "react";
import { convertArtwork } from "./convert";
import { prepareInput } from "./input";
import { artworkSVG } from "./render";
import type { Artwork, Project } from "./types";

type ShapeDesign = {
  art: Artwork;
  fills: Record<number, number>;
  outline?: number;
};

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
  const [draft, setDraft] = useState<{ source: Project; art: Artwork }>();
  const [failure, setFailure] = useState("");
  const [selected, setSelected] = useState<number>();
  const [fills, setFills] = useState<Record<number, number>>(
    () => project.shapeFills ?? {},
  );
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
  const region = regions.find(({ id }) => id === selected) ?? regions[0];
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
  if (art?.shapeDots?.contours.length) used.add(outline ?? 0);
  for (const mark of art?.shapeDots?.interiors ?? []) {
    const ink = mark.region === undefined ? undefined : fills[mark.region];
    if (ink !== undefined) used.add(ink);
  }
  const exceedsBudget = used.size > settings.colors;
  const inkOptions = art?.palette.map((marker, index) => (
    <option key={marker.id} value={index}>
      {marker.code ? `#${marker.code} · ` : ""}
      {marker.name}
    </option>
  ));
  function setRegionInk(value: string) {
    if (!region) return;
    setFills((previous) => {
      const next = { ...previous };
      if (value === "") delete next[region.id];
      else next[region.id] = Number(value);
      return next;
    });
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
        Choose a region in the outline, then assign an ink or leave the paper
        blank. Generate when the dotted preview is ready.
      </p>
      {failure && <p role="alert">{failure}</p>}
      {!art && !failure && <p role="status">Preparing the outline…</p>}
      {art && preview && (
        <>
          <div className="shape-dots-panels">
            <figure>
              <svg
                role="img"
                aria-label="Selectable shape outline"
                viewBox={`0 0 ${art.width} ${art.height}`}
              >
                <rect width={art.width} height={art.height} fill="#fff" />
                {regions.map(({ id, paths }) => (
                  <path
                    key={id}
                    d={paths.join(" ")}
                    data-shape-region={id}
                    fill={
                      !fillable.has(id) || fills[id] === undefined
                        ? "#fff"
                        : (art.palette[fills[id]]?.hex ?? "#fff")
                    }
                    fillRule="evenodd"
                    stroke={id === region?.id ? "#23785e" : "#4b5952"}
                    strokeWidth={id === region?.id ? 2 : 1}
                    vectorEffect="non-scaling-stroke"
                    onClick={() => setSelected(id)}
                  >
                    <title>Region {id + 1}</title>
                  </path>
                ))}
              </svg>
              <figcaption>Outline</figcaption>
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
          <div className="shape-dots-controls">
            <label className="field">
              Region
              <select
                disabled={!region}
                value={region?.id ?? ""}
                onChange={(event) =>
                  setSelected(Number(event.currentTarget.value))
                }
              >
                {!region && <option value="">No fillable regions</option>}
                {regions.map(({ id }) => (
                  <option key={id} value={id}>
                    Region {id + 1}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Region ink
              <select
                disabled={!region || !fillable.has(region.id)}
                value={region ? (fills[region.id] ?? "") : ""}
                onChange={(event) => setRegionInk(event.currentTarget.value)}
              >
                <option value="">Leave paper</option>
                {inkOptions}
              </select>
            </label>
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
                <option value="">Default dark ink</option>
                {inkOptions}
              </select>
            </label>
          </div>
          {region && !fillable.has(region.id) && (
            <p className="hint">
              No interior dots fit in this region at the current size and dot
              limits.
            </p>
          )}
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
