import { rgb } from "./color";
import type { DotGeometry, DotMark } from "./dots";
import type { Box } from "./subject-types";
import type { Artwork, Marker } from "./types";

const luma = (r: number, g: number, b: number) =>
  0.213 * r + 0.715 * g + 0.072 * b;
const spread = (r: number, g: number, b: number) =>
  Math.max(r, g, b) - Math.min(r, g, b);

// Require two agreeing scans across the same bright edge or shadow seam.
function contourAt(
  p: number,
  directions: number[][],
  light: Float32Array,
  tint: Uint8Array,
  source: Uint8ClampedArray,
) {
  if (tint[p] > 44 || light[p] < 90 || source[4 * p + 3] < 240) return false;
  for (const [along, across] of directions) {
    let rising = 0,
      falling = 0,
      seam = 0;
    for (let j = -1; j <= 1; j++) {
      const k = p + j * across;
      let opaque = true;
      for (let q = -2; q <= 2; q++)
        if (source[4 * (k + q * along) + 3] < 240) opaque = false;
      if (!opaque) continue;
      const left = 0.65 * light[k - 2 * along] + 0.35 * light[k - along];
      const right = 0.65 * light[k + 2 * along] + 0.35 * light[k + along];
      const whiteLeft = left >= 169 && tint[k - 2 * along] < 36;
      const whiteRight = right >= 169 && tint[k + 2 * along] < 36;
      if (whiteLeft && left - right > 40 && light[k] < left + 4) falling++;
      if (whiteRight && right - left > 40 && light[k] < right + 4) rising++;
      if (whiteLeft && whiteRight && Math.min(left, right) - light[k] > 21)
        seam++;
    }
    if (Math.max(rising, falling, seam) >= 2) return true;
  }
  return false;
}

/** Use the unadjusted crop to reserve paper and recover pale boundaries.
 * Face boxes are normalized to this crop. The original placement, mark IDs
 * and selected marker inventory stay fixed. */
export function preserveWhiteMarks(
  art: Artwork,
  g: DotGeometry,
  raw: DotMark[],
  faces: { box: Box }[],
  source: Uint8ClampedArray,
  markers: Marker[],
): DotMark[] {
  if (!art.dotField || !raw.length) return raw;
  const { width: w, height: h } = art.dotField;
  if (source.length !== 4 * w * h) return raw;
  const tones = art.palette.map(({ hex, id }, index) => {
    const [r, g, b] = rgb(hex);
    return {
      index,
      light: luma(r, g, b),
      tint: spread(r, g, b),
      enabled: markers.some((m) => m.enabled && m.id === id),
    };
  });
  const score = (tone: (typeof tones)[number]) => tone.light - 0.6 * tone.tint;
  const gray = tones
    .filter((t) => t.enabled && t.tint <= 43 && t.light > 56 && t.light < 249)
    .sort((a, b) => score(b) - score(a))[0];
  if (!gray) return raw;
  const slate = tones
    .filter((t) => t.enabled && t.tint < 45 && t.light > 50 && t.light < 130)
    .sort((a, b) => b.light - a.light)[0];
  // When the lightest neutral in the palette is still dark (such as Maui 18),
  // restrain error-diffusion shading so bright whites stay clean paper instead
  // of dark-neutral speckles. True light grays (>= 175) retain full shading.
  const darkness = Math.max(0, Math.min(1, (175 - gray.light) / 75));
  const whiteFloor = 249 - 17 * darkness;
  const gain = 1.32 - 0.77 * darkness;
  const cap = 0.82 - 0.17 * darkness;
  const meanCutoff = Math.min(248, whiteFloor);

  const sx = (art.width * g.pitch) / w,
    sy = (art.height * g.pitch) / h;
  const originalInk = (m: DotMark) => tones[m.color ?? art.assignments[m.cell]];
  const changes = new Map<number, number | null>();
  // Carry coverage error separately in four columns, so one side of the
  // page cannot determine the shading of the opposite side.
  const error = [0, 0, 0, 0];
  for (const m of raw.slice().sort((a, b) => a.y - b.y || a.x - b.x)) {
    const x = Math.floor((m.x - g.left) / sx),
      y = Math.floor((m.y - g.top) / sy);
    const ink = originalInk(m);
    if (
      !ink ||
      ink.light < 145 ||
      ink.tint < 52 ||
      x < 1 ||
      y < 1 ||
      x >= w - 1 ||
      y >= h - 1
    )
      continue;
    let neutral = 0,
      mean = 0;
    for (let v = y - 1; v <= y + 1; v++)
      for (let u = x - 1; u <= x + 1; u++) {
        const p = 4 * (u + v * w),
          r = source[p],
          green = source[p + 1],
          b = source[p + 2];
        const value = luma(r, green, b);
        if (value >= 150 && spread(r, green, b) <= 30 && source[p + 3] > 200)
          neutral++;
        mean += value / 9;
      }
    if (neutral < 7 || mean < 159) continue;
    const column = Math.floor((4 * x) / w);
    error[column] += Math.min(
      cap,
      Math.max(0, ((whiteFloor - mean) / (255 - gray.light)) * gain),
    );
    if (error[column] >= 0.5 && mean < meanCutoff) {
      error[column]--;
      changes.set(m.id, gray.index);
    } else changes.set(m.id, null);
  }
  // Check the original positions, including those reserved for paper, so
  // a seam can reclaim an existing dot without changing physical spacing.
  if (slate) {
    const light = new Float32Array(w * h),
      tint = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = 4 * i,
        r = source[p],
        green = source[p + 1],
        b = source[p + 2];
      light[i] = luma(r, green, b);
      tint[i] = spread(r, green, b);
    }
    const directions = [
      [1, w],
      [w, 1],
      [w + 1, w - 1],
      [w - 1, w + 1],
    ];
    for (const m of raw) {
      const x = Math.floor(((m.x - g.left) * w) / (g.pitch * art.width)),
        y = Math.floor(((m.y - g.top) * h) / (g.pitch * art.height));
      const ink = originalInk(m);
      if (!ink || ink.light < 125 || x < 4 || x >= w - 4 || y < 4 || y >= h - 4)
        continue;
      if (
        faces.some(
          ({ box: b }) =>
            Math.abs(x / w - b.x - b.width / 2) < 0.53 * b.width &&
            Math.abs(y / h - b.y - b.height / 2) < 0.53 * b.height,
        )
      )
        continue;
      if (contourAt(x + y * w, directions, light, tint, source))
        changes.set(m.id, slate.index);
    }
  }
  if (!changes.size) return raw;
  const result: DotMark[] = [];
  for (const m of raw) {
    const color = changes.get(m.id);
    if (color !== null) result.push(color === undefined ? m : { ...m, color });
  }
  return result;
}
