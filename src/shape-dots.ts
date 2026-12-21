import { distance, lab, rgb } from "./color";
import {
  geometry,
  regionsFor,
  simplifyRegions,
  tonePixels,
} from "./processing";
import { labelFootprint } from "./symbols";
import { colorShapeContours, isPaperShape } from "./shape-auto-fill";
import type { Artwork, Marker, Region, Settings, ShapeDotMark } from "./types";

const pointsPerMm = 72 / 25.4;
const clearance = 0.45 * pointsPerMm;
type Point = [number, number];
type Edge = { a: number; b: number; cost: number };
type ShapeVersion = NonNullable<Artwork["shapeDots"]>["version"];

function sourceRegions(pixels: number[][], w: number, h: number) {
  const parent = pixels.map((_, i) => i);
  const sizes = new Int32Array(pixels.length).fill(1);
  const internal = new Float32Array(pixels.length);
  const sums = pixels.map((v) => [...v]);
  const edges: Edge[] = [];
  const add = (a: number, b: number) => {
    edges.push({ a, b, cost: Math.sqrt(distance(pixels[a], pixels[b])) });
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x + 1 < w) add(i, i + 1);
      if (y + 1 < h) add(i, i + w);
    }
  edges.sort((a, b) => a.cost - b.cost);
  const root = (i: number) => {
    while (i !== parent[i]) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  function merge(a: number, b: number, cost: number) {
    if (sizes[a] < sizes[b]) [a, b] = [b, a];
    parent[b] = a;
    sizes[a] += sizes[b];
    for (let k = 0; k < 3; k++) sums[a][k] += sums[b][k];
    internal[a] = Math.max(internal[a], internal[b], cost);
  }
  function meanDelta(a: number, b: number) {
    let squared = 0;
    for (let k = 0; k < 3; k++)
      squared += (sums[a][k] / sizes[a] - sums[b][k] / sizes[b]) ** 2;
    return Math.sqrt(squared);
  }
  // Compare source Lab differences before selecting or assigning any physical ink.
  // A component mean test prevents a gradual ramp from chaining widely separated tones.
  for (const { a, b, cost } of edges) {
    const left = root(a),
      right = root(b);
    if (left === right || cost > 27) continue;
    const limit = (i: number) => internal[i] + 41 / Math.sqrt(sizes[i]);
    if (
      cost <= Math.min(limit(left), limit(right)) &&
      meanDelta(left, right) <= 15
    )
      merge(left, right, cost);
  }
  const minimumArea = Math.max(2, Math.ceil(pixels.length * 0.0006));
  for (const { a, b, cost } of edges) {
    const left = root(a),
      right = root(b);
    if (
      left !== right &&
      Math.min(sizes[left], sizes[right]) < minimumArea &&
      (cost < 26 || meanDelta(left, right) < 25)
    )
      merge(left, right, cost);
  }
  return pixels.map((_, i) => root(i));
}

function contourChains(art: Artwork, version: ShapeVersion) {
  const { width: w, height: h } = art;
  const stride = w + 1;
  const edges = new Map<number, Set<number>>();
  const owners = new Map<number, Map<number, Region[]>>();
  const code = ([x, y]: Point) => y * stride + x;
  const point = (v: number): Point => [v % stride, Math.floor(v / stride)];
  for (const region of art.regions)
    for (const path of region.paths) {
      const coordinates = path.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
      const points = Array.from(
        { length: coordinates.length / 2 },
        (_, i): Point => [coordinates[2 * i], coordinates[2 * i + 1]],
      );
      points.forEach((a, index) => {
        const b = points[(index + 1) % points.length];
        const alongPage =
          (a[0] === b[0] && (a[0] === 0 || a[0] === w)) ||
          (a[1] === b[1] && (a[1] === 0 || a[1] === h));
        if (alongPage) return;
        const start = code(a),
          end = code(b);
        if (start === end) return;
        if (!edges.has(start)) edges.set(start, new Set());
        if (!edges.has(end)) edges.set(end, new Set());
        edges.get(start)!.add(end);
        edges.get(end)!.add(start);
        if (version === 2) {
          const left = Math.min(start, end);
          const right = Math.max(start, end);
          if (!owners.has(left)) owners.set(left, new Map());
          const links = owners.get(left)!;
          if (!links.has(right)) links.set(right, []);
          links.get(right)!.push(region);
        }
      });
    }
  const junctions = new Set(
    [...edges]
      .filter(([, neighbors]) => neighbors.size !== 2)
      .map(([vertex]) => vertex),
  );
  function follow(start: number, next: number) {
    const points = [point(start)];
    let previous = start;
    do {
      edges.get(previous)!.delete(next);
      edges.get(next)!.delete(previous);
      points.push(point(next));
      previous = next;
      if (next === start || junctions.has(next)) break;
      next = edges.get(next)!.values().next().value ?? -1;
    } while (next >= 0);
    return points;
  }
  const chains: {
    points: Point[];
    region?: number;
    adjacentRegion?: number;
  }[] = [];
  for (const vertex of [...junctions, ...edges.keys()])
    for (const next of edges.get(vertex)!) {
      const points = follow(vertex, next);
      if (version === 1) {
        chains.push({ points });
        continue;
      }
      // Simplification pins vertices where three or more source regions meet.
      // One measured region pair therefore owns the whole traced chain.
      const pair = owners
        .get(Math.min(vertex, next))
        ?.get(Math.max(vertex, next));
      if (
        !pair ||
        pair.length !== 2 ||
        pair.every((region) => isPaperShape(region))
      )
        continue;
      const [first, second] = pair;
      const [owner, neighbor] =
        !isPaperShape(first) &&
        (isPaperShape(second) || first.sourceLab![0] <= second.sourceLab![0])
          ? pair
          : [second, first];
      chains.push({ points, region: owner.id, adjacentRegion: neighbor.id });
    }
  return chains;
}

function roundCorners(chain: Point[]): Point[] {
  const points: Point[] = [chain[0]];
  const near = (corner: Point, neighbor: Point): Point => {
    const dx = neighbor[0] - corner[0],
      dy = neighbor[1] - corner[1];
    const scale = Math.min(0.42 / Math.hypot(dx, dy), 0.33);
    return [corner[0] + dx * scale, corner[1] + dy * scale];
  };
  for (let i = 1; i + 1 < chain.length; i++) {
    const corner = chain[i];
    const before = near(corner, chain[i - 1]);
    const after = near(corner, chain[i + 1]);
    // Round only a sub-cell neighborhood so the contour remains measured.
    points.push(
      before,
      [
        (before[0] + 2 * corner[0] + after[0]) / 4,
        (before[1] + 2 * corner[1] + after[1]) / 4,
      ],
      after,
    );
  }
  points.push(chain[chain.length - 1]);
  return points;
}

function elongatedFillFrame(region: Region, width: number, pitch: number) {
  const n = region.cells.length;
  let x = 0,
    y = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (const cell of region.cells) {
    const cx = (cell % width) + 0.5,
      cy = Math.floor(cell / width) + 0.5;
    x += cx;
    y += cy;
    xx += cx * cx;
    yy += cy * cy;
    xy += cx * cy;
  }
  x /= n;
  y /= n;
  // Include the continuous unit-square footprint in the covariance.
  xx = xx / n - x * x + 1 / 12;
  yy = yy / n - y * y + 1 / 12;
  xy = xy / n - x * y;
  const difference = Math.hypot(xx - yy, 2 * xy);
  if (xx + yy + difference < 4 * (xx + yy - difference)) return;
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  let minU = Infinity,
    maxU = -Infinity,
    minV = Infinity,
    maxV = -Infinity;
  for (const cell of region.cells) {
    const dx = (cell % width) + 0.5 - x,
      dy = Math.floor(cell / width) + 0.5 - y;
    const u = dx * cos + dy * sin,
      v = dy * cos - dx * sin;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const halfCell = (Math.abs(cos) + Math.abs(sin)) / 2;
  return {
    x: x * pitch,
    y: y * pitch,
    cos,
    sin,
    minU: (minU - halfCell) * pitch,
    maxU: (maxU + halfCell) * pitch,
    minV: (minV - halfCell) * pitch,
    maxV: (maxV + halfCell) * pitch,
  };
}

function packShapes(
  art: Artwork,
  settings: Settings,
  regionAt: number[],
  version: ShapeVersion,
) {
  const g = geometry(settings, art.width, art.height);
  const contourDiameter = settings.minDot * pointsPerMm;
  const fillDiameter = settings.diameter * pointsPerMm;
  const contours: ShapeDotMark[] = [],
    interiors: ShapeDotMark[] = [];
  if (g.pitch <= 0 || contourDiameter > fillDiameter)
    return { contours, interiors };

  const width = art.width * g.pitch,
    height = art.height * g.pitch;
  const style = (diameter: number) => {
    const font = Math.min(6, diameter * 0.8);
    return {
      diameter,
      font,
      footprint: Math.max(diameter, labelFootprint(art.palette, font)),
    };
  };
  const outlineStyle = style(contourDiameter),
    fillStyle = style(fillDiameter);
  const bucketSize =
    Math.max(outlineStyle.footprint, fillStyle.footprint) + clearance;
  const buckets = new Map<string, ShapeDotMark[]>();
  let id = art.assignments.length;
  function add(
    x: number,
    y: number,
    kind: ShapeDotMark["kind"],
    region?: number,
    adjacentRegion?: number,
  ) {
    const properties = kind === "outline" ? outlineStyle : fillStyle;
    const radius = properties.footprint / 2;
    if (x < radius || y < radius || x + radius > width || y + radius > height)
      return;
    const ix = Math.floor(x / bucketSize),
      iy = Math.floor(y / bucketSize);
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        for (const mark of buckets.get(`${ix + dx},${iy + dy}`) ?? [])
          if (
            Math.hypot(mark.x - x - g.left, mark.y - y - g.top) <
            (mark.footprint + properties.footprint) / 2 + clearance
          )
            return;
    const cell = Math.floor(y / g.pitch) * art.width + Math.floor(x / g.pitch);
    const mark = {
      id: id++,
      cell,
      x: x + g.left,
      y: y + g.top,
      kind,
      region,
      ...(adjacentRegion === undefined ? {} : { adjacentRegion }),
      color: region === undefined ? 0 : art.regions[region].color,
      ...properties,
    };
    const key = `${ix},${iy}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(mark);
    (kind === "outline" ? contours : interiors).push(mark);
  }

  const step = outlineStyle.footprint + clearance + 0.16;
  for (const { points, region, adjacentRegion } of contourChains(
    art,
    version,
  )) {
    const chain = roundCorners(points);
    // Oversample the traced path so the packer can follow curves without crowding.
    let offset = step / 2;
    for (let i = 1; i < chain.length; i++) {
      const [ax, ay] = chain[i - 1],
        [bx, by] = chain[i];
      const segment = Math.hypot(bx - ax, by - ay) * g.pitch;
      for (; offset < segment; offset += step / 4) {
        const t = offset / segment;
        add(
          (ax + (bx - ax) * t) * g.pitch,
          (ay + (by - ay) * t) * g.pitch,
          "outline",
          region,
          adjacentRegion,
        );
      }
      offset -= segment;
    }
  }
  const fillStep = fillStyle.footprint + clearance + 1.2;
  const rr = fillStyle.footprint / 2 + clearance / 2;
  const rowStep = (fillStep * Math.sqrt(3)) / 2;
  function tryFill(x: number, y: number, accepts: (region: number) => boolean) {
    if (x < rr || y < rr || x + rr > width || y + rr > height) return;
    const cx = Math.floor(x / g.pitch),
      cy = Math.floor(y / g.pitch);
    const region = regionAt[cy * art.width + cx];
    if (!accepts(region)) return;
    for (
      let py = Math.floor((y - rr) / g.pitch);
      py <= Math.floor((y + rr) / g.pitch);
      py++
    )
      for (
        let px = Math.floor((x - rr) / g.pitch);
        px <= Math.floor((x + rr) / g.pitch);
        px++
      ) {
        const dx = Math.max(px * g.pitch - x, 0, x - (px + 1) * g.pitch);
        const dy = Math.max(py * g.pitch - y, 0, y - (py + 1) * g.pitch);
        if (
          dx * dx + dy * dy < rr * rr &&
          regionAt[py * art.width + px] !== region
        )
          return;
      }
    add(x, y, "fill", region);
  }

  const elongated = new Map(
    art.regions.flatMap((region) => {
      if (version === 1) return [];
      const frame = elongatedFillFrame(region, art.width, g.pitch);
      return frame ? [[region.id, frame] as const] : [];
    }),
  );
  const broad = (region: number) => !elongated.has(region);
  for (let row = 0, y = rr; y + rr <= height; row++, y += rowStep)
    for (
      let x = rr + ((row % 2) * fillStep) / 2;
      x + rr <= width;
      x += fillStep
    )
      tryFill(x, y, broad);

  for (const [region, frame] of elongated) {
    const { minU, maxU, minV, maxV, x, y, cos, sin } = frame;
    const belongs = (candidate: number) => candidate === region;
    for (let row = Math.ceil(minV / rowStep); row * rowStep <= maxV; row++) {
      const v = row * rowStep;
      const offset = (Math.abs(row % 2) * fillStep) / 2;
      for (
        let col = Math.ceil((minU - offset) / fillStep);
        col * fillStep + offset <= maxU;
        col++
      ) {
        const u = col * fillStep + offset;
        tryFill(x + u * cos - v * sin, y + u * sin + v * cos, belongs);
      }
    }
  }
  return { contours, interiors };
}

export function processShapeDots(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  settings: Settings,
  markers: Marker[],
  version: ShapeVersion = 2,
): Artwork {
  const pixels = tonePixels(data, w, h, settings).map(lab);
  const sourceLabels = sourceRegions(pixels, w, h);
  const regions = simplifyRegions(regionsFor(sourceLabels, w, h), w, h, 0.65);
  const regionAt = new Array<number>(pixels.length);
  const means = regions.map((region) => {
    const sum = [0, 0, 0];
    for (const cell of region.cells) {
      regionAt[cell] = region.id;
      for (let k = 0; k < 3; k++) sum[k] += pixels[cell][k];
    }
    return sum.map((value) => value / region.cells.length);
  });

  const palette = markers
    .filter((m) => m.enabled && /^#[\da-f]{6}$/i.test(m.hex))
    .sort((a, b) => lab(rgb(a.hex))[0] - lab(rgb(b.hex))[0]);
  if (!palette.length) throw Error("Enable at least one valid marker swatch.");
  const labs = palette.map((m) => lab(rgb(m.hex)));
  regions.forEach((region) => {
    const sourceLab = means[region.id];
    region.sourceLab = sourceLab;
    region.color = labs.reduce(
      (best, ink, i) =>
        distance(ink, sourceLab) < distance(labs[best], sourceLab) ? i : best,
      0,
    );
  });
  const art: Artwork = {
    mode: "dots",
    width: w,
    height: h,
    regions,
    palette,
    assignments: regionAt.map((region) => regions[region].color),
  };
  art.shapeDots = { version, ...packShapes(art, settings, regionAt, version) };
  if (version === 2) colorShapeContours(art, settings.colors, regionAt);
  return art;
}
