import { distance, lab, rgb } from "./color";
import type { Artwork, Project, Region, ShapeDotMark } from "./types";

export function isPaperShape(region: Region, markerLab?: number[]) {
  const source = region.sourceLab ?? markerLab;
  return !!source && source[0] >= 96 && Math.hypot(source[1], source[2]) <= 5;
}

export function shapeMarkInks(
  art: Artwork,
  project?: Pick<Project, "shapeFills" | "shapeOutline">,
) {
  return (mark: ShapeDotMark) =>
    mark.kind === "outline"
      ? (project?.shapeOutline ??
        (art.shapeDots?.version === 2 ? mark.color : 0))
      : project?.shapeFills?.[mark.region!];
}

export function autoShapeFills(
  art: Artwork,
  maxColors: number,
  outline?: number,
): Record<number, number> {
  const { shapeDots } = art;
  if (!shapeDots || !art.palette.length || maxColors < 1) return {};
  const fillable = new Set(shapeDots.interiors.map(({ region }) => region));
  const outlineInks = new Set<number>();
  for (const mark of shapeDots.contours)
    outlineInks.add(outline ?? (shapeDots.version === 2 ? mark.color : 0));
  return allocateShapeInks(art, maxColors, fillable, outlineInks);
}

export function colorShapeContours(
  art: Artwork,
  maxColors: number,
  regionAt: number[],
) {
  const { contours, interiors } = art.shapeDots!;
  const filled = new Set(interiors.map(({ region }) => region!));
  const owners = new Map<number, number>();
  const regions = new Set(filled);
  for (const { region } of contours) {
    if (owners.has(region!)) continue;
    const owner = filled.has(region!)
      ? region!
      : paperTransitionOwner(art, art.regions[region!], filled, regionAt);
    owners.set(region!, owner);
    regions.add(owner);
  }
  const colors = allocateShapeInks(art, maxColors, regions, new Set());
  for (const mark of contours)
    mark.color = colors[owners.get(mark.region!)!] ?? 0;
}

function paperTransitionOwner(
  art: Artwork,
  region: Region,
  filled: ReadonlySet<number>,
  regionAt: number[],
) {
  const width = art.width;
  const adjacent = new Set<number>();
  for (const cell of region.cells) {
    const x = cell % width;
    if (x > 0) adjacent.add(regionAt[cell - 1]);
    if (x < width - 1) adjacent.add(regionAt[cell + 1]);
    if (cell >= width) adjacent.add(regionAt[cell - width]);
    if (cell + width < regionAt.length) adjacent.add(regionAt[cell + width]);
  }
  adjacent.delete(region.id);
  const neighbors = [...adjacent].map((id) => art.regions[id]);
  const papers = neighbors.filter((neighbor) => isPaperShape(neighbor));
  const source = region.sourceLab!;
  let owner = region.id;
  let bestError = 7 ** 2;
  // A narrow sampled transition between paper and a colored area can adopt
  // the adjacent area’s ink. An independently colored accent stays eligible.
  for (const neighbor of neighbors) {
    if (!filled.has(neighbor.id) || isPaperShape(neighbor)) continue;
    const colored = neighbor.sourceLab!;
    for (const paper of papers) {
      const neutral = paper.sourceLab!;
      const direction = neutral.map((value, k) => value - colored[k]);
      const along = direction.reduce(
        (sum, value, k) => sum + value * (source[k] - colored[k]),
        0,
      );
      const fraction = along / distance(neutral, colored);
      if (fraction <= 0 || fraction >= 1) continue;
      const expected = colored.map(
        (value, k) => value + fraction * direction[k],
      );
      const error = distance(expected, source);
      if (error < bestError) {
        owner = neighbor.id;
        bestError = error;
      }
    }
  }
  return owner;
}

function allocateShapeInks(
  art: Artwork,
  maxColors: number,
  occupied: ReadonlySet<number | undefined>,
  chosen: Set<number>,
): Record<number, number> {
  const markers = art.palette.map(({ hex }) => lab(rgb(hex)));
  const reserved = [...chosen];
  const regions = art.regions.flatMap((region) => {
    if (!occupied.has(region.id)) return [];
    const source = region.sourceLab ?? markers[region.color];
    if (!source) return [];
    // Leave nearly white, neutral source tones as paper wherever they occur.
    // A colored shape that reaches the frame is still eligible for fill.
    if (isPaperShape(region, source)) return [];
    const distances = markers.map((ink) => distance(ink, source));
    return [
      {
        id: region.id,
        // Balance broad shapes against smaller, distinct accents.
        weight: Math.sqrt(region.cells.length),
        distances,
        closest: distances.reduce(
          (best, value, ink) => (value < distances[best] ? ink : best),
          0,
        ),
        ink: reserved.reduce<number | undefined>(
          (best, ink) =>
            best === undefined || distances[ink] < distances[best] ? ink : best,
          undefined,
        ),
      },
    ];
  });
  if (!regions.length) return {};

  const closest = new Set([
    ...chosen,
    ...regions.map(({ closest }) => closest),
  ]);
  if (closest.size <= maxColors)
    return Object.fromEntries(regions.map(({ id, closest }) => [id, closest]));

  while (chosen.size < Math.min(maxColors, markers.length)) {
    // The first ink minimizes total error. Later inks reduce the error left
    // by the inks already selected, including the outline when it prints.
    let bestInk: number | undefined;
    let bestCost = Infinity;
    for (const ink of markers.keys()) {
      if (chosen.has(ink)) continue;
      const cost = regions.reduce(
        (sum, region) =>
          sum +
          region.weight *
            Math.min(
              region.distances[ink],
              region.ink === undefined
                ? Infinity
                : region.distances[region.ink],
            ),
        0,
      );
      if (cost < bestCost) {
        bestInk = ink;
        bestCost = cost;
      }
    }
    if (bestInk === undefined) break;
    const ink = bestInk;
    let improved = false;
    for (const region of regions) {
      if (
        region.ink === undefined ||
        region.distances[ink] < region.distances[region.ink]
      ) {
        region.ink = ink;
        improved = true;
      }
    }
    if (!improved) break;
    chosen.add(ink);
  }
  const fills: Record<number, number> = {};
  for (const { id, ink } of regions) {
    if (ink !== undefined) fills[id] = ink;
  }
  return fills;
}
