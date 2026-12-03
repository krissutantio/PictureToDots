import type { ShapeMaskSettings } from "./types";

export const shapeMaskDefaults: ShapeMaskSettings = {
  version: 1,
  mode: "threshold",
  threshold: 0.42,
  contrast: 1,
  local: 0,
  coverage: 0.4,
  minSpeck: 2,
};

const clamp = (value: number) => Math.max(0, Math.min(1, value));

function averageFootprints(
  w: number,
  h: number,
  tw: number,
  th: number,
  channels: number,
  read: (index: number, channel: number) => number,
) {
  const result = new Float64Array(tw * th * channels);
  const width = w / tw,
    height = h / th;
  const area = width * height;
  for (let y = 0; y < th; y++) {
    const top = y * height,
      bottom = Math.min(h, (y + 1) * height);
    for (let x = 0; x < tw; x++) {
      const left = x * width,
        right = Math.min(w, (x + 1) * width);
      const target = (y * tw + x) * channels;
      for (let py = Math.floor(top); py < bottom; py++) {
        const dy = Math.min(py + 1, bottom) - Math.max(py, top);
        for (let px = Math.floor(left); px < right; px++) {
          const dx = Math.min(px + 1, right) - Math.max(px, left);
          const weight = (dx * dy) / area;
          const source = py * w + px;
          for (let k = 0; k < channels; k++)
            result[target + k] += read(source, k) * weight;
        }
      }
    }
  }
  return result;
}

export function averageMaskColors(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  tw: number,
  th: number,
) {
  return averageFootprints(w, h, tw, th, 3, (index, channel) => {
    const alpha = data[index * 4 + 3] / 255;
    return data[index * 4 + channel] * alpha + 255 * (1 - alpha);
  });
}

function localBias(
  ink: Float64Array,
  w: number,
  h: number,
  rx: number,
  ry: number,
  local: number,
) {
  if (local === 0) return () => 0;
  const stride = w + 1;
  const sum = new Float64Array(stride * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += ink[y * w + x];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }
  const mean = sum[sum.length - 1] / ink.length;
  return (i: number) => {
    const x = i % w,
      y = Math.floor(i / w);
    const left = Math.max(0, x - rx),
      right = Math.min(w, x + rx + 1);
    const top = Math.max(0, y - ry),
      bottom = Math.min(h, y + ry + 1);
    const total =
      sum[bottom * stride + right] -
      sum[top * stride + right] -
      sum[bottom * stride + left] +
      sum[top * stride + left];
    return local * (total / ((right - left) * (bottom - top)) - mean);
  };
}

function cleanSpecks(mask: Uint8Array, w: number, h: number, minimum: number) {
  if (minimum <= 1) return;
  const visited = new Uint8Array(mask.length);
  for (let seed = 0; seed < mask.length; seed++) {
    if (!mask[seed] || visited[seed]) continue;
    const component = [seed];
    visited[seed] = 1;
    for (let q = 0; q < component.length; q++) {
      const i = component[q],
        x = i % w,
        y = Math.floor(i / w);
      for (let py = Math.max(0, y - 1); py <= Math.min(h - 1, y + 1); py++)
        for (let px = Math.max(0, x - 1); px <= Math.min(w - 1, x + 1); px++) {
          const next = py * w + px;
          if (!mask[next] || visited[next]) continue;
          visited[next] = 1;
          component.push(next);
        }
    }
    if (component.length < minimum) for (const i of component) mask[i] = 0;
  }
}

function diffuse(
  ink: Float64Array,
  support: Float64Array,
  w: number,
  h: number,
) {
  const mask = new Uint8Array(ink.length);
  const add = (x: number, y: number, amount: number) => {
    if (x >= 0 && x < w && y < h && support[y * w + x] > 0)
      ink[y * w + x] += amount;
  };
  for (let y = 0; y < h; y++) {
    const dir = y % 2 === 0 ? 1 : -1;
    for (let offset = 0; offset < w; offset++) {
      const x = dir > 0 ? offset : w - 1 - offset,
        i = y * w + x;
      mask[i] = Number(ink[i] >= 0.5);
      const error = (ink[i] - mask[i]) / 16;
      add(x + dir, y, 7 * error);
      add(x - dir, y + 1, 3 * error);
      add(x, y + 1, 5 * error);
      add(x + dir, y + 1, error);
    }
  }
  return mask;
}

/** Occupancy derives from the source before any physical marker is selected. */
export function shapeMask(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  tw: number,
  th: number,
  settings: ShapeMaskSettings = shapeMaskDefaults,
  subject?: { foreground?: Float32Array; backgroundDotReduction: number },
) {
  const { contrast, threshold, coverage, local, minSpeck } = settings;
  const ink = Float64Array.from({ length: w * h }, (_, i) => {
    const offset = i * 4;
    // Alpha composite onto white before measuring departure from paper.
    const least = Math.min(data[offset], data[offset + 1], data[offset + 2]);
    const amount = (1 - least / 255) * (data[offset + 3] / 255);
    return amount === 0 ? 0 : clamp((amount - 0.5) * contrast + 0.5);
  });

  if (settings.mode === "dither") {
    const grid = averageFootprints(w, h, tw, th, 1, (i) => ink[i]);
    const bias = localBias(grid, tw, th, 3, 3, local);
    const drive = grid.map((amount, i) =>
      amount === 0 ? 0 : clamp(amount + 0.5 - clamp(threshold + bias(i))),
    );
    if (settings.subjectAwareV1 === 1 && subject) {
      const { foreground, backgroundDotReduction } = subject;
      if (
        Number.isFinite(backgroundDotReduction) &&
        backgroundDotReduction > 0 &&
        backgroundDotReduction <= 100 &&
        foreground instanceof Float32Array &&
        foreground.length === ink.length &&
        foreground.every((value) => value >= 0 && value <= 1) &&
        foreground.some((value) => value < 0.5) &&
        foreground.some((value) => value > 0.5)
      ) {
        const backgroundInk = averageFootprints(
          w,
          h,
          tw,
          th,
          1,
          (i) => ink[i] * (1 - foreground[i]),
        );
        // Use the reference layout's reduction curve and retain scene ink
        // even at maximum strength. Weight mixed cells by measured ink.
        const reduction = 0.8 * Math.sqrt(backgroundDotReduction / 100);
        for (let i = 0; i < drive.length; i++)
          if (grid[i] > 0)
            drive[i] *= 1 - reduction * (backgroundInk[i] / grid[i]);
      }
    }
    return diffuse(drive, grid, tw, th);
  }

  const bias = localBias(
    ink,
    w,
    h,
    Math.round((3 * w) / tw),
    Math.round((3 * h) / th),
    local,
  );
  const sourceMask = ink.map((amount, i) =>
    Number(amount > 0 && amount >= clamp(threshold + bias(i))),
  );
  const scores = averageFootprints(w, h, tw, th, 1, (i) => sourceMask[i]);
  const mask = Uint8Array.from(scores, (score) =>
    Number(score > 0 && score + 1e-8 >= coverage),
  );
  cleanSpecks(mask, tw, th, minSpeck);
  return mask;
}
