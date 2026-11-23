import { expect, it } from "vitest";
import { blurFace } from "../src/face-blur";

it("softens isolated facial-detail-sized marks while retaining connected frame-sized contrast", () => {
  const w = 100,
    h = 100;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([200, 160, 135, 255], i * 4);
  const set = (x: number, y: number, rgb = [25, 25, 25]) =>
    data.set([...rgb, 255], (y * w + x) * 4);
  for (const x0 of [24, 54])
    for (let y = 38; y <= 54; y++)
      for (let x = x0; x <= x0 + 20; x++)
        if (x <= x0 + 1 || x >= x0 + 19 || y <= 39 || y >= 53) set(x, y);
  for (let x = 44; x <= 54; x++) for (let y = 45; y <= 46; y++) set(x, y);
  // Small eye, brow and nose-like marks are a synthetic size/contrast control,
  // not facial landmarks supplied to the production code.
  for (let x = 32; x < 34; x++)
    for (let y = 45; y < 47; y++) set(x, y, [60, 40, 30]);
  for (let x = 28; x < 38; x++) set(x, 31, [75, 50, 35]);
  for (let x = 48; x < 51; x++)
    for (let y = 60; y < 63; y++) set(x, y, [135, 95, 70]);
  const original = data.slice();
  const result = blurFace(data, w, h, 10, 10, 90, 90, 5);
  expect(result.data[(45 * w + 32) * 4]).toBeGreaterThan(120);
  expect(result.data[(31 * w + 32) * 4]).toBeGreaterThan(130);
  expect(result.data[(61 * w + 49) * 4]).toBeGreaterThan(160);
  expect([
    ...result.data.slice((45 * w + 24) * 4, (45 * w + 24) * 4 + 3),
  ]).toEqual([25, 25, 25]);
  expect(result.keep[45 * w + 24]).toBe(1);
  expect(result.keep[45 * w + 32]).toBe(0);
  expect(result.data.slice(0, 40)).toEqual(data.slice(0, 40));
  expect(data).toEqual(original);
  expect(blurFace(data, w, h, 10, 10, 90, 90, 0).data).toEqual(data);
});

it("uses the same face boundary on both axes when the crop rotates", () => {
  const w = 31,
    h = 25;
  const left = 5,
    right = 24,
    top = 3,
    bottom = 20;
  const data = new Uint8ClampedArray(w * h * 4);
  const rotated = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const inside = x >= left && x < right && y >= top && y < bottom;
      const color = inside
        ? [170 + (x % 7), 150 + (y % 5), 115, 255]
        : [x % 3 === 0 ? 255 : 0, 220, 10, 240];
      data.set(color, (y * w + x) * 4);
      rotated.set(color, (x * h + h - 1 - y) * 4);
    }
  const result = blurFace(data, w, h, left, top, right, bottom, 3);
  const turned = blurFace(rotated, h, w, h - bottom, left, h - top, right, 3);
  let largestDifference = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const j = x * h + h - 1 - y;
      for (let k = 0; k < 4; k++)
        largestDifference = Math.max(
          largestDifference,
          Math.abs(result.data[i * 4 + k] - turned.data[j * 4 + k]),
        );
    }
  expect(largestDifference).toBeLessThanOrEqual(1);
  expect(result.data.slice((7 * w + 2) * 4, (7 * w + left) * 4)).toEqual(
    data.slice((7 * w + 2) * 4, (7 * w + left) * 4),
  );
});
