// Low-pass face detail, retaining only broad connected dark measurements.
export function blurFace(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
  sigma: number,
) {
  const fw = right - left,
    fh = bottom - top;
  const out = new Uint8ClampedArray(data),
    keep = new Uint8Array(w * h);
  if (fw < 3 || fh < 3 || sigma <= 0) return { data: out, keep };
  const radius = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - radius) / sigma) ** 2),
  );
  const total = kernel.reduce((a, b) => a + b, 0);
  const temp = new Float32Array(fw * fh * 3),
    blurred = new Float32Array(fw * fh * 3);
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++)
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let d = -radius; d <= radius; d++)
          sum +=
            data[
              ((y + top) * w + left + Math.max(0, Math.min(fw - 1, x + d))) *
                4 +
                k
            ] * kernel[d + radius];
        temp[(y * fw + x) * 3 + k] = sum / total;
      }
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++)
      for (let k = 0; k < 3; k++) {
        let sum = 0;
        for (let d = -radius; d <= radius; d++)
          sum +=
            temp[(Math.max(0, Math.min(fh - 1, y + d)) * fw + x) * 3 + k] *
            kernel[d + radius];
        blurred[(y * fw + x) * 3 + k] = sum / total;
      }
  const luma = (v: ArrayLike<number>, i: number) =>
    v[i] * 0.2126 + v[i + 1] * 0.7152 + v[i + 2] * 0.0722;
  let mean = 0;
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++)
      mean += luma(data, ((y + top) * w + x + left) * 4);
  mean /= fw * fh;
  const dark = new Uint8Array(fw * fh),
    seen = new Uint8Array(fw * fh);
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++) {
      const i = y * fw + x,
        source = luma(data, ((y + top) * w + x + left) * 4);
      dark[i] = Number(
        source < Math.min(mean * 0.7, luma(blurred, i * 3) - 10),
      );
    }
  for (let seed = 0; seed < dark.length; seed++) {
    if (!dark[seed] || seen[seed]) continue;
    const cells = [seed];
    seen[seed] = 1;
    for (let q = 0; q < cells.length; q++) {
      const i = cells[q],
        x = i % fw,
        y = Math.floor(i / fw);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy,
            j = yy * fw + xx;
          if (xx < 0 || yy < 0 || xx >= fw || yy >= fh || seen[j] || !dark[j])
            continue;
          seen[j] = 1;
          cells.push(j);
        }
    }
    if (cells.length >= fw * fh * 0.02)
      for (const i of cells)
        keep[(Math.floor(i / fw) + top) * w + (i % fw) + left] = 1;
  }
  for (let y = 0; y < fh; y++)
    for (let x = 0; x < fw; x++) {
      const i = (y + top) * w + x + left;
      const blend = keep[i]
        ? 0
        : Math.min(1, Math.min(x, y, fw - 1 - x, fh - 1 - y) / sigma);
      for (let k = 0; k < 3; k++)
        out[i * 4 + k] =
          data[i * 4 + k] * (1 - blend) + blurred[(y * fw + x) * 3 + k] * blend;
    }
  return { data: out, keep };
}
