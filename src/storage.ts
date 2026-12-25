import { maxAttempts } from "./free-dots";
import { captureTextLimit, isSwatchHex, swatchesPerSheet } from "./calibration";
import { maxFaceAnchors } from "./face-treatment";
import { shapeMarkInks } from "./shape-auto-fill";
import { isSymbol, markerLabel } from "./symbols";
import { openDB } from "idb";
import {
  defaults,
  type Notebook,
  type NotebookEntry,
  type Project,
  type Marker,
  type Palette,
} from "./types";
const db = () =>
  openDB("paper-pigment", 1, {
    upgrade(db) {
      db.createObjectStore("projects", { keyPath: "id" });
      db.createObjectStore("preferences");
    },
  });
export async function saveProject(p: Project) {
  return (await db()).put("projects", p);
}
export async function getProjects(): Promise<Project[]> {
  return (await (await db()).getAll("projects")).sort(
    (a, b) => b.updated - a.updated,
  );
}
export async function deleteProject(id: string) {
  return (await db()).delete("projects", id);
}
export async function savePreference(key: string, value: unknown) {
  return (await db()).put("preferences", value, key);
}
export async function getPreference(key: string) {
  return (await db()).get("preferences", key);
}

let notebookConnection: ReturnType<typeof db> | undefined;
async function notebookTransaction() {
  notebookConnection ??= db().catch((error) => {
    notebookConnection = undefined;
    throw error;
  });
  const connection = await notebookConnection;
  try {
    return connection.transaction("preferences", "readwrite");
  } catch (error) {
    notebookConnection = undefined;
    throw error;
  }
}

async function writeNotebookLibrary(
  tx: Awaited<ReturnType<typeof notebookTransaction>>,
  entries: NotebookEntry[],
) {
  const active = entries[0];
  try {
    await tx.store.put(entries, "notebooks");
    if (active) {
      await tx.store.put(active.id, "activeNotebook");
      await tx.store.put(active.notebook, "notebook");
    } else {
      await tx.store.delete("activeNotebook");
      await tx.store.delete("notebook");
    }
    await tx.done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // The transaction may already have aborted.
    }
    await tx.done.catch(() => {});
    throw error;
  }
}

export async function getNotebooks(
  initial: Notebook,
): Promise<NotebookEntry[]> {
  const tx = await notebookTransaction();
  const stored = await tx.store.get("notebooks");
  const activeId = await tx.store.get("activeNotebook");
  if (!Array.isArray(stored)) {
    const legacy = await tx.store.get("notebook");
    const entries = [
      {
        id: typeof activeId === "string" ? activeId : "default",
        updated: Date.now(),
        notebook: Array.isArray(legacy?.pages) ? legacy : initial,
      },
    ];
    await writeNotebookLibrary(tx, entries);
    return entries;
  }

  // An empty library is authoritative after the last notebook is deleted.
  const entries: NotebookEntry[] = stored.filter(
    (entry) =>
      typeof entry?.id === "string" && Array.isArray(entry.notebook?.pages),
  );
  const active = entries.find((entry) => entry.id === activeId);
  const ordered = active
    ? [active, ...entries.filter((entry) => entry.id !== active.id)]
    : entries;
  if (
    ordered.length !== stored.length ||
    ordered[0]?.id !== stored[0]?.id ||
    ordered[0]?.id !== activeId
  ) {
    await writeNotebookLibrary(tx, ordered);
  } else {
    await tx.done;
  }
  return ordered;
}

async function changeNotebooks(
  change: (entries: NotebookEntry[]) => NotebookEntry[] | undefined,
) {
  const tx = await notebookTransaction();
  const entries: NotebookEntry[] = (await tx.store.get("notebooks")) ?? [];
  const next = change(entries);
  if (next === undefined) {
    await tx.done;
    return { entries, changed: false };
  }
  await writeNotebookLibrary(tx, next);
  return { entries: next, changed: true };
}

export function saveNotebookEntry(entry: NotebookEntry, create: boolean) {
  return changeNotebooks((entries) => {
    // A tab editing a deleted notebook must not reinsert it during autosave.
    if (!create && !entries.some((item) => item.id === entry.id)) return;
    return [entry, ...entries.filter((item) => item.id !== entry.id)];
  });
}

export function activateNotebook(id: string) {
  return changeNotebooks((entries) => {
    const entry = entries.find((item) => item.id === id);
    if (!entry) return;
    return [
      { ...entry, updated: Date.now() },
      ...entries.filter((item) => item.id !== id),
    ];
  });
}

export async function deleteNotebookEntry(id: string) {
  const { entries } = await changeNotebooks((entries) =>
    entries.filter((item) => item.id !== id),
  );
  return entries;
}

function validMarker(value: unknown): value is Marker {
  const m = value as Marker;
  return (
    !!m &&
    typeof m.id === "string" &&
    typeof m.name === "string" &&
    isSwatchHex(m.hex) &&
    typeof m.enabled === "boolean" &&
    (m.symbol === undefined || isSymbol(m.symbol)) &&
    (m.code === undefined ||
      (typeof m.code === "string" && m.code.length <= 64))
  );
}

function validCalibration(palette: Palette) {
  const value = palette.calibration;
  const markerIds = new Set(palette.markers.map((marker) => marker.id));
  const captured = new Set<string>();
  return (
    value === undefined ||
    (!!value &&
      Array.isArray(value.captures) &&
      value.captures.length <= 100 &&
      value.captures.every(
        (capture) =>
          !!capture &&
          Number.isInteger(capture.sheet) &&
          capture.sheet >= 1 &&
          capture.sheet <= Math.ceil(100 / swatchesPerSheet) &&
          typeof capture.paper === "string" &&
          [capture.lighting, capture.conditions].every(
            (text) =>
              typeof text === "string" && text.length <= captureTextLimit,
          ) &&
          Array.isArray(capture.markerIds) &&
          capture.markerIds.length > 0 &&
          capture.markerIds.length <= swatchesPerSheet &&
          capture.markerIds.every((id) => {
            if (
              typeof id !== "string" ||
              !markerIds.has(id) ||
              captured.has(id)
            )
              return false;
            captured.add(id);
            return true;
          }),
      ))
  );
}

export function validateNativePalette(value: unknown): value is Palette {
  const p = value as Palette;
  return (
    !!p &&
    typeof p.name === "string" &&
    typeof p.paper === "string" &&
    typeof p.verified === "boolean" &&
    Array.isArray(p.markers) &&
    p.markers.length > 0 &&
    p.markers.length <= 100 &&
    p.markers.every(validMarker) &&
    new Set(p.markers.map((marker) => marker.id)).size === p.markers.length &&
    new Set(p.markers.map(markerLabel)).size === p.markers.length &&
    validCalibration(p)
  );
}

export function validateProject(p: unknown): p is Project {
  // Malformed nested JSON must be rejected without crashing the import UI.
  try {
    return validateProjectData(p);
  } catch {
    return false;
  }
}
function validateProjectData(p: unknown): p is Project {
  const x = p as Project;
  if (
    !x ||
    x.version !== 1 ||
    typeof x.id !== "string" ||
    typeof x.title !== "string" ||
    x.title.length > 500 ||
    typeof x.image !== "string" ||
    !/^data:image\/(png|jpeg|webp);base64,/.test(x.image) ||
    !x.settings ||
    !["dots", "lines"].includes(x.settings.mode) ||
    !x.palette ||
    !Array.isArray(x.palette.markers) ||
    x.palette.markers.length < 1 ||
    x.palette.markers.length > 100
  )
    return false;
  if (!x.palette.markers.every(validMarker) || !validCalibration(x.palette))
    return false;
  if (
    new Set(x.palette.markers.map(markerLabel)).size !==
    x.palette.markers.length
  )
    return false;
  const limits: Record<string, [number, number]> = {
    columns: [12, 100],
    colors: [1, 60],
    lineDetail: [48, 160],
    minRegion: [1, 1000],
    regionMm2: [1, 60],
    edgePreservation: [10, 95],
    simplification: [0, 1],
    smoothing: [0, 4],
    thickness: [0.1, 5],
    brightness: [-100, 100],
    contrast: [0.1, 3],
    saturation: [0, 3],
    rotation: [0, 270],
    crop: [1, 3],
    cropX: [0, 100],
    cropY: [0, 100],
    width: [3, 12],
    height: [3, 17],
    margin: [0.15, 0.6],
    binding: [0.3, 0.9],
    bleed: [0, 0.125],
    diameter: [0.5, 5],
    minDot: [0.5, 5],
  };
  for (const [key, [min, max]] of Object.entries(limits)) {
    const v = (x.settings as unknown as Record<string, unknown>)[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
      return false;
  }
  const mask = x.settings.shapeMask;
  if (mask !== undefined) {
    if (
      !mask ||
      x.settings.shapeDots ||
      mask.version !== 1 ||
      !["threshold", "dither"].includes(mask.mode) ||
      [mask.threshold, mask.local, mask.coverage].some(
        (n) => !Number.isFinite(n) || n < 0 || n > 1,
      ) ||
      !Number.isFinite(mask.contrast) ||
      mask.contrast < 0.5 ||
      mask.contrast > 2 ||
      !Number.isInteger(mask.minSpeck) ||
      mask.minSpeck < 0 ||
      mask.minSpeck > 100 ||
      (mask.adaptive !== undefined && mask.adaptive !== 1) ||
      (mask.subjectAwareV1 !== undefined &&
        (mask.subjectAwareV1 !== 1 || mask.mode !== "dither"))
    )
      return false;
  }
  const maskActive = x.settings.mode === "dots" && !!mask;
  const adaptiveMask =
    maskActive &&
    mask?.adaptive === 1 &&
    x.settings.dotLayout === "adaptive" &&
    x.settings.dotLayoutVersion >= 2;
  if (
    x.settings.preserveWhites !== undefined &&
    typeof x.settings.preserveWhites !== "boolean"
  )
    return false;
  const validArt = (a: NonNullable<Project["art"]>) => {
    if (
      !a ||
      !["dots", "lines"].includes(a.mode) ||
      !Number.isInteger(a.width) ||
      a.width < 1 ||
      a.width > 200 ||
      !Number.isInteger(a.height) ||
      a.height < 1 ||
      a.height > 2000 ||
      !Array.isArray(a.palette) ||
      a.palette.length > (a.shapeDots ? 100 : 60) ||
      !a.palette.length ||
      !a.palette.every(validMarker) ||
      !Array.isArray(a.assignments) ||
      a.assignments.length !== a.width * a.height
    )
      return false;
    const validColor = (v: number) =>
      Number.isInteger(v) && v >= -1 && v < a.palette.length;
    if (
      !a.assignments.every(validColor) ||
      !Array.isArray(a.regions) ||
      a.regions.length > a.assignments.length
    )
      return false;
    if (
      (maskActive
        ? a.shapeMaskVersion !== 1
        : a.shapeMaskVersion !== undefined) ||
      (adaptiveMask
        ? a.dotField?.shapeMaskV1 === undefined
        : a.dotField?.shapeMaskV1 !== undefined) ||
      (maskActive && !adaptiveMask && a.dotField !== undefined) ||
      (maskActive && a.shapeDots !== undefined)
    )
      return false;
    if (a.shapeDots !== undefined) {
      const shape = a.shapeDots;
      if (
        !shape ||
        a.mode !== "dots" ||
        (shape.version !== 1 && shape.version !== 2) ||
        !Array.isArray(shape.contours) ||
        !Array.isArray(shape.interiors) ||
        shape.contours.length + shape.interiors.length > 80000
      )
        return false;
      const ids = new Set<number>();
      const regionIds = new Set(a.regions.map((region) => region.id));
      for (const [kind, marks] of [
        ["outline", shape.contours],
        ["fill", shape.interiors],
      ] as const)
        for (const mark of marks) {
          if (
            !mark ||
            !Number.isInteger(mark.id) ||
            mark.id < a.assignments.length ||
            ids.has(mark.id) ||
            !Number.isInteger(mark.cell) ||
            mark.cell < 0 ||
            mark.cell >= a.assignments.length ||
            mark.kind !== kind ||
            (kind === "outline" && shape.version === 1
              ? mark.region !== undefined
              : mark.region === undefined || !regionIds.has(mark.region)) ||
            (kind === "outline" && shape.version === 2
              ? mark.adjacentRegion === undefined ||
                mark.adjacentRegion === mark.region ||
                !regionIds.has(mark.adjacentRegion)
              : mark.adjacentRegion !== undefined) ||
            [mark.x, mark.y, mark.diameter, mark.font, mark.footprint].some(
              (n) => !Number.isFinite(n) || n < 0,
            ) ||
            mark.x > x.settings.width * 72 ||
            mark.y > x.settings.height * 72 ||
            mark.diameter < (x.settings.minDot * 72) / 25.4 - 1e-6 ||
            mark.diameter > (x.settings.diameter * 72) / 25.4 + 1e-6 ||
            mark.font <= 0 ||
            mark.footprint < mark.diameter ||
            mark.color < 0 ||
            !validColor(mark.color)
          )
            return false;
          ids.add(mark.id);
        }
    }
    if (a.whiteMarksV1 !== undefined) {
      const changes = a.whiteMarksV1;
      const start = a.assignments.length;
      const limit = a.dotField?.assignments?.length;
      if (
        a.mode !== "dots" ||
        !limit ||
        !Array.isArray(changes) ||
        changes.length > maxAttempts + limit ||
        !changes.every(
          (pair) =>
            Array.isArray(pair) &&
            pair.length === 2 &&
            Number.isInteger(pair[0]) &&
            pair[0] >= start &&
            pair[0] < start + maxAttempts + limit &&
            validColor(pair[1]),
        ) ||
        new Set(changes.map(([id]) => id)).size !== changes.length
      )
        return false;
    }
    if (a.dotField !== undefined) {
      const f = a.dotField;
      if (
        !f ||
        !Number.isInteger(f.width) ||
        !Number.isInteger(f.height) ||
        f.width < 1 ||
        f.height < 1 ||
        f.width > 2048 ||
        f.height > 2048 ||
        f.width * f.height > 800000 ||
        !Array.isArray(f.assignments) ||
        f.assignments.length !== f.width * f.height ||
        !f.assignments.every(validColor) ||
        (f.shapeMaskV1 !== undefined &&
          (!Array.isArray(f.shapeMaskV1) ||
            f.shapeMaskV1.length !== f.assignments.length ||
            !f.shapeMaskV1.every(
              (v, i) =>
                (v === 0 || v === 1) && (v === 0) === (f.assignments[i] === -1),
            ))) ||
        [
          f.importance,
          f.backgroundQuietV1,
          f.portraitV1,
          f.portraitV2?.evidence,
          f.portraitV3?.evidence,
        ].some(
          (map) =>
            map !== undefined &&
            (!Array.isArray(map) ||
              map.length !== f.assignments.length ||
              !map.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)),
        ) ||
        [f.portraitV2, f.portraitV3].some(
          (portrait) =>
            portrait !== undefined &&
            (!portrait ||
              !Array.isArray(portrait.evidence) ||
              !Array.isArray(portrait.toneArea) ||
              portrait.toneArea.length !== a.assignments.length ||
              !portrait.toneArea.every((v) => v === 0 || v === 1)),
        )
      )
        return false;
    }
    if (a.diagnostics !== undefined) {
      const d = a.diagnostics;
      if (
        !d ||
        ![d.importance, d.edges].every(
          (map) =>
            Array.isArray(map) &&
            map.length === a.assignments.length &&
            map.every((v) => Number.isFinite(v) && v >= 0 && v <= 1),
        ) ||
        !d.metrics ||
        (d.metrics.eyeSeparationCells !== undefined &&
          (!Number.isFinite(d.metrics.eyeSeparationCells) ||
            d.metrics.eyeSeparationCells < 0)) ||
        !Array.isArray(d.metrics.warnings) ||
        !d.metrics.warnings.every((w) => typeof w === "string") ||
        ![
          d.metrics.sourceEdgeContrast,
          d.metrics.outputEdgeContrast,
          d.metrics.edgeAlignment,
          d.metrics.protectedCells,
          d.metrics.regions,
          d.metrics.faceSamples,
        ].every(Number.isFinite)
      )
        return false;
    }
    return a.regions.every(
      (r) =>
        Number.isInteger(r.id) &&
        validColor(r.color) &&
        (r.sourceLab === undefined ||
          (Array.isArray(r.sourceLab) &&
            r.sourceLab.length === 3 &&
            Number.isFinite(r.sourceLab[0]) &&
            Number.isFinite(r.sourceLab[1]) &&
            Number.isFinite(r.sourceLab[2]))) &&
        Array.isArray(r.cells) &&
        r.cells.every(
          (i) => Number.isInteger(i) && i >= 0 && i < a.assignments.length,
        ) &&
        Array.isArray(r.paths) &&
        r.paths.every(
          (path) => typeof path === "string" && /^[MLZ0-9. ,\-]+$/.test(path),
        ) &&
        Array.isArray(r.label) &&
        r.label.length === 2 &&
        r.label.every(Number.isFinite) &&
        Number.isFinite(r.clearance),
    );
  };
  if (x.art && (x.art.mode !== x.settings.mode || !validArt(x.art)))
    return false;
  if (
    (x.settings.shapeDots !== undefined &&
      typeof x.settings.shapeDots !== "boolean") ||
    (x.settings.shapeDots &&
      (x.settings.mode !== "dots" || (x.art && !x.art.shapeDots))) ||
    (x.art?.shapeDots && !x.settings.shapeDots)
  )
    return false;
  const shapeArt = x.art?.shapeDots ? x.art : undefined;
  const shapeRegionIds = new Set(shapeArt?.regions.map(({ id }) => String(id)));
  const enabled = new Map(
    x.palette.markers
      .filter((marker) => marker.enabled)
      .map((marker) => [marker.id, marker.hex]),
  );
  const paletteIndex = (index: number) =>
    Number.isInteger(index) &&
    index >= 0 &&
    !!shapeArt?.palette[index]?.enabled &&
    enabled.get(shapeArt.palette[index].id) === shapeArt.palette[index].hex;
  if (
    shapeArt &&
    (!shapeArt.palette.every((_, index) => paletteIndex(index)) ||
      new Set(shapeArt.palette.map(({ id }) => id)).size !==
        shapeArt.palette.length)
  )
    return false;
  if (x.shapeOutline !== undefined && !paletteIndex(x.shapeOutline))
    return false;
  if (
    x.shapeFills !== undefined &&
    (!shapeArt ||
      !x.shapeFills ||
      Array.isArray(x.shapeFills) ||
      typeof x.shapeFills !== "object" ||
      !Object.entries(x.shapeFills).every(
        ([key, index]) =>
          /^\d+$/.test(key) && shapeRegionIds.has(key) && paletteIndex(index),
      ))
  )
    return false;
  if (
    !x.edits ||
    !Object.entries(x.edits).every(
      ([k, v]) =>
        /^\d+$/.test(k) &&
        Number.isInteger(v) &&
        v >= -1 &&
        v < (x.art?.palette.length || 60),
    )
  )
    return false;
  const shape = shapeArt?.shapeDots;
  if (shape && shapeArt) {
    const inkForMark = shapeMarkInks(shapeArt, x);
    const used = new Set<number>();
    for (const mark of [...shape.contours, ...shape.interiors]) {
      const selected = inkForMark(mark);
      if (selected === undefined) continue;
      const ink = x.edits[mark.id] ?? x.edits[mark.cell] ?? selected;
      if (ink >= 0) {
        if (!paletteIndex(ink)) return false;
        used.add(ink);
      }
    }
    if (used.size > x.settings.colors) return false;
  }
  const featureNumbers: Record<string, [number, number]> = {
    featureStrength: [0, 100],
    backgroundSimplification: [0, 100],
    backgroundDotReduction: [0, 100],
    edgeEmphasis: [0, 100],
    localContrast: [0, 100],
    textureRemoval: [0, 100],
    minFeatureSize: [0.5, 3],
  };
  for (const [key, [min, max]] of Object.entries(featureNumbers)) {
    const value = (x.settings as unknown as Record<string, unknown>)[key];
    if (
      value !== undefined &&
      (typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < min ||
        value > max)
    )
      return false;
  }
  if (
    x.settings.priority !== undefined &&
    ![
      "Color Accuracy",
      "Balanced",
      "Feature Preservation",
      "Maximum Recognizability",
      "Portrait Simplification",
      "Subject Silhouette",
    ].includes(x.settings.priority)
  )
    return false;
  for (const [key, values] of Object.entries({
    dotLayout: ["regular", "adaptive"],
    facialDetail: ["Low", "Medium", "High"],
    subjectKind: [
      "Auto",
      "Portrait",
      "Animal",
      "Flower / plant",
      "Building",
      "Landscape",
      "General object",
    ],
  })) {
    const value = (x.settings as unknown as Record<string, unknown>)[key];
    if (value !== undefined && !values.includes(value as string)) return false;
  }
  if (
    x.settings.preserveHair !== undefined &&
    typeof x.settings.preserveHair !== "boolean"
  )
    return false;
  if (x.cropReview !== undefined && typeof x.cropReview !== "boolean")
    return false;
  if (x.settings.rotation % 90 !== 0) return false;
  if (
    x.framing !== undefined &&
    (![x.framing.cx, x.framing.cy, x.framing.zoom].every(Number.isFinite) ||
      x.framing.cx < -0.5 ||
      x.framing.cx > 1.5 ||
      x.framing.cy < -0.5 ||
      x.framing.cy > 1.5 ||
      x.framing.zoom < 0.5 ||
      x.framing.zoom > 8 ||
      typeof x.framing.allowOutside !== "boolean")
  )
    return false;
  const point = (p: { x: number; y: number }) =>
    p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= -0.5 &&
    p.x <= 1.5 &&
    p.y >= -0.5 &&
    p.y <= 1.5;
  if (
    x.importanceStrokes !== undefined &&
    (!Array.isArray(x.importanceStrokes) ||
      x.importanceStrokes.length > 500 ||
      !x.importanceStrokes.every(
        (stroke) =>
          Array.isArray(stroke.points) &&
          stroke.points.length > 0 &&
          stroke.points.length <= 5000 &&
          stroke.points.every(point) &&
          Number.isFinite(stroke.radius) &&
          stroke.radius >= 0.005 &&
          stroke.radius <= 0.2 &&
          [1, -1].includes(stroke.value),
      ))
  )
    return false;
  const box = (b: { x: number; y: number; width: number; height: number }) =>
    b &&
    point(b) &&
    Number.isFinite(b.width) &&
    Number.isFinite(b.height) &&
    b.width > 0 &&
    b.width < 3 &&
    b.height > 0 &&
    b.height < 3;
  if (
    x.originalFaceAnchors !== undefined &&
    (!Array.isArray(x.originalFaceAnchors) ||
      x.originalFaceAnchors.length > maxFaceAnchors ||
      !x.originalFaceAnchors.every(box))
  )
    return false;
  const validFaces = (faces: NonNullable<Project["analysis"]>["faces"]) => {
    if (!Array.isArray(faces) || faces.length > 5) return false;
    for (const f of faces) {
      if (
        !box(f.box) ||
        !Array.isArray(f.points) ||
        f.points.length > 500 ||
        !f.points.every(point) ||
        !f.groups ||
        !Array.isArray(f.groups.eyes) ||
        f.groups.eyes.length !== 2 ||
        !Array.isArray(f.groups.brows) ||
        f.groups.brows.length !== 2
      )
        return false;
      for (const group of [
        ...f.groups.eyes,
        ...f.groups.brows,
        f.groups.nose,
        f.groups.mouth,
        f.groups.oval,
      ])
        if (
          !Array.isArray(group) ||
          !group.length ||
          group.length > 500 ||
          !group.every(point)
        )
          return false;
    }
    return true;
  };
  if (x.portraitFaces !== undefined) {
    const { faces, rect, rotation } = x.portraitFaces;
    if (
      !x.analysis ||
      !validFaces(faces) ||
      !faces.length ||
      !Number.isFinite(rotation) ||
      rotation % 90 !== 0 ||
      !rect ||
      ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.width > 2 ||
      rect.height > 2 ||
      rect.x < -1.5 ||
      rect.y < -1.5 ||
      rect.x > 1.5 ||
      rect.y > 1.5
    )
      return false;
  }
  if (x.analysis !== undefined) {
    const a = x.analysis;
    if (
      !Number.isInteger(a.width) ||
      !Number.isInteger(a.height) ||
      a.width < 1 ||
      a.height < 1 ||
      a.width > 512 ||
      a.height > 512 ||
      !box(a.box) ||
      !Number.isFinite(a.confidence) ||
      a.confidence < 0 ||
      a.confidence > 1 ||
      ![
        "Auto",
        "Portrait",
        "Animal",
        "Flower / plant",
        "Building",
        "Landscape",
        "General object",
      ].includes(a.kind) ||
      ![
        "face landmarks",
        "object detector",
        "image classifier + saliency",
        "generic saliency",
      ].includes(a.method) ||
      !["ready", "fallback"].includes(a.modelStatus) ||
      typeof a.message !== "string" ||
      !Array.isArray(a.saliency) ||
      !Array.isArray(a.edges) ||
      a.saliency.length !== a.width * a.height ||
      a.edges.length !== a.saliency.length ||
      ![...a.saliency, ...a.edges].every(
        (v) => Number.isFinite(v) && v >= 0 && v <= 1,
      ) ||
      !validFaces(a.faces)
    )
      return false;
  }
  if (
    x.originalFile !== undefined &&
    (typeof x.originalFile.name !== "string" ||
      typeof x.originalFile.type !== "string" ||
      typeof x.originalFile.data !== "string" ||
      !/^data:image\/(png|jpeg|webp);base64,/.test(x.originalFile.data))
  )
    return false;
  if (
    x.settings.dotLayoutVersion !== undefined &&
    ![1, 2, 3].includes(x.settings.dotLayoutVersion)
  )
    return false;
  const dotLayoutVersion =
    x.settings.dotLayoutVersion ??
    (x.settings.dotLayout === "adaptive" ? 1 : 2);
  x.settings = {
    ...defaults,
    ...x.settings,
    dotLayout: x.settings.dotLayout || "regular",
    dotLayoutVersion,
  };
  // Cached modes are an optimization, not trusted import input.
  delete x.variants;
  return true;
}

// One key per saved copy keeps independent tabs from overwriting the whole library.
const collectionKey = (name: string) =>
  "marker-set:" + name.trim().toLowerCase();
export async function savedMarkerSets(): Promise<Palette[]> {
  const values = await (
    await db()
  ).getAll(
    "preferences",
    IDBKeyRange.bound("marker-set:", "marker-set;", false, true),
  );
  return values.filter(validateNativePalette);
}
export async function saveMarkerSet(palette: Palette) {
  if (
    !palette.name.trim() ||
    !validateNativePalette(palette) ||
    !palette.markers.some((m) => m.enabled)
  )
    throw Error("Check the collection name, marker values and enabled colors.");
  await (await db()).add("preferences", palette, collectionKey(palette.name));
}
export async function removeMarkerSet(name: string) {
  await (await db()).delete("preferences", collectionKey(name));
}
