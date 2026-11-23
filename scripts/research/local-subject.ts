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
  // Average nearby similar measurements within each detected face.
  const blend = (s.textureRemoval / 100) * map.strength;
  const step = Math.max(
    1,
    Math.round(w / (s.mode === "dots" ? s.columns : s.lineDetail) / 2),
  );
  const range = 3 * 24 ** 2;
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
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const i = y * w + x;
        if (background[i]) continue;
        const base = i * 4;
        if (
          s.white &&
          data[base] > 244 &&
          data[base + 1] > 244 &&
          data[base + 2] > 244
        )
          continue;
        const sum = [data[base], data[base + 1], data[base + 2]];
        let support = 1;
        for (const dy of [-step, 0, step])
          for (const dx of [-step, 0, step]) {
            const xx = x + dx,
              yy = y + dy;
            if (
              (!dx && !dy) ||
              xx < left ||
              xx >= right ||
              yy < top ||
              yy >= bottom
            )
              continue;
            const j = yy * w + xx;
            if (background[j]) continue;
            const sample = j * 4;
            const delta =
              (data[base] - data[sample]) ** 2 +
              (data[base + 1] - data[sample + 1]) ** 2 +
              (data[base + 2] - data[sample + 2]) ** 2;
            const weight = Math.exp(-delta / range);
            for (let k = 0; k < 3; k++) sum[k] += data[sample + k] * weight;
            support += weight;
          }
        for (let k = 0; k < 3; k++)
          out[base + k] =
            data[base + k] * (1 - blend) + (sum[k] / support) * blend;
      }
  }
  return { data: out, foreground: Float32Array.from(background, (v) => 1 - v) };
}
