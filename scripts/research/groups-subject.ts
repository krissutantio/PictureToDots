import { cropPoint } from "./crop";
import type { Settings } from "./types";
import type { Box, FeatureData, SubjectAnalysis } from "./subject-types";

export const subjectSilhouettePriority = "Subject Silhouette";

// Conservative border-connected neutral background estimate, not segmentation.
export function simplifySubject(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  s: Settings,
  analysis: SubjectAnalysis | undefined,
  rect: Box,
  map: FeatureData,
) {
  const out = new Uint8ClampedArray(data);
  if (map.strength === 0)
    return { data: out, foreground: new Float32Array(w * h).fill(1) };
  const background = new Uint8Array(w * h);
  const queue: number[] = [];
  const neutral = (i: number) => {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2];
    return (
      Math.min(r, g, b) >
        170 - Math.min(75, s.backgroundSimplification * 1.37) &&
      Math.max(r, g, b) - Math.min(r, g, b) < 55
    );
  };
  const add = (i: number) => {
    if (
      background[i] ||
      !neutral(i) ||
      map.protected[i] ||
      map.importance[i] > 0.72
    )
      return;
    const x = i % w,
      y = Math.floor(i / w);
    // A wider measured gradient catches antialiased boundaries that one-pixel
    // flood steps can cross. Do not manufacture a subject contour.
    const radius = Math.max(1, Math.round(Math.min(w, h) / 120));
    for (const [dx, dy] of [
      [radius, 0],
      [-radius, 0],
      [0, radius],
      [0, -radius],
    ]) {
      const xx = x + dx,
        yy = y + dy;
      if (xx < 0 || xx >= w || yy < 0 || yy >= h) continue;
      const j = yy * w + xx;
      if (
        [0, 1, 2].some((k) => Math.abs(data[i * 4 + k] - data[j * 4 + k]) > 32)
      )
        return;
    }
    background[i] = 1;
    queue.push(i);
  };
  for (let x = 0; x < w; x++) {
    add(x);
    // The bottom often contains cropped clothing, not background.
  }
  for (let y = 0; y < h; y++) {
    add(y * w);
    add(y * w + w - 1);
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q],
      x = i % w,
      y = Math.floor(i / w);
    for (const j of [
      x > 0 ? i - 1 : -1,
      x < w - 1 ? i + 1 : -1,
      y > 0 ? i - w : -1,
      y < h - 1 ? i + w : -1,
    ]) {
      if (j < 0) continue;
      let delta = 0;
      for (let k = 0; k < 3; k++)
        delta = Math.max(delta, Math.abs(data[i * 4 + k] - data[j * 4 + k]));
      if (delta < 16) add(j);
    }
  }
  // Simplify each measured connected region toward its own average. Never
  // whiten an estimated background: keeping scene context is the default.
  const visited = new Uint8Array(w * h);
  const mix = s.backgroundSimplification / 100;
  for (const seed of queue) {
    if (visited[seed]) continue;
    const region = [seed],
      sum = [0, 0, 0];
    visited[seed] = 1;
    for (let q = 0; q < region.length; q++) {
      const i = region[q],
        x = i % w,
        y = Math.floor(i / w);
      for (let k = 0; k < 3; k++) sum[k] += data[i * 4 + k];
      for (const j of [
        x > 0 ? i - 1 : -1,
        x < w - 1 ? i + 1 : -1,
        y > 0 ? i - w : -1,
        y < h - 1 ? i + w : -1,
      ]) {
        if (j >= 0 && background[j] && !visited[j]) {
          visited[j] = 1;
          region.push(j);
        }
      }
    }
    for (const i of region) {
      for (let k = 0; k < 3; k++)
        out[i * 4 + k] =
          data[i * 4 + k] * (1 - mix) + (sum[k] / region.length) * mix;
      map.importance[i] *= 1 - mix * 0.65;
    }
  }
  // Move face luminance toward three source-derived tones while retaining chroma.
  const blend = (s.textureRemoval / 100) * map.strength;
  const luma = (i: number) =>
    data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722;
  for (const face of analysis?.faces || []) {
    const a = cropPoint({ x: face.box.x, y: face.box.y }, rect, s.rotation);
    const b = cropPoint(
      { x: face.box.x + face.box.width, y: face.box.y + face.box.height },
      rect,
      s.rotation,
    );
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x) * w));
    const right = Math.min(w, Math.ceil(Math.max(a.x, b.x) * w));
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y) * h));
    const bottom = Math.min(h, Math.ceil(Math.max(a.y, b.y) * h));
    const cells: number[] = [];
    const histogram = new Uint32Array(256);
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const i = y * w + x;
        if (
          background[i] ||
          (s.white &&
            data[i * 4] > 244 &&
            data[i * 4 + 1] > 244 &&
            data[i * 4 + 2] > 244)
        )
          continue;
        cells.push(i);
        histogram[Math.round(luma(i))]++;
      }
    if (cells.length === 0) continue;
    const tone = [];
    let seen = 0;
    for (let v = 0; v < histogram.length && tone.length < 3; v++) {
      seen += histogram[v];
      while (
        tone.length < 3 &&
        seen >= (cells.length * (tone.length + 0.5)) / 3
      )
        tone.push(v);
    }
    const group = (v: number) => {
      if (v <= (tone[0] + tone[1]) / 2) return 0;
      return v <= (tone[1] + tone[2]) / 2 ? 1 : 2;
    };
    for (let pass = 0; pass < 6; pass++) {
      const weight = [0, 0, 0],
        sum = [0, 0, 0];
      histogram.forEach((count, v) => {
        if (!count) return;
        const k = group(v);
        weight[k] += count;
        sum[k] += v * count;
      });
      tone.forEach((_, k) => {
        if (weight[k]) tone[k] = sum[k] / weight[k];
      });
    }
    for (const i of cells) {
      const value = luma(i);
      const shift = (tone[group(value)] - value) * blend;
      for (let k = 0; k < 3; k++) out[i * 4 + k] = data[i * 4 + k] + shift;
    }
  }
  return { data: out, foreground: Float32Array.from(background, (v) => 1 - v) };
}
