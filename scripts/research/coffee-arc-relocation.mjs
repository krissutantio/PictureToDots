import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const [fieldsDirectory, outputDirectory, replayDirectory] =
  process.argv.slice(2);
assert(
  fieldsDirectory && outputDirectory,
  "Pass the baseline fields and an existing output directory",
);
const load = async (dir, name) =>
  JSON.parse(await readFile(join(dir, name), "utf8"));
const offsets = {};
const redCodes = new Set(["1", "2", "3"]);
const roi = { left: 162, right: 193, top: 48, bottom: 91 };
for (const budget of [12, 60]) {
  const name = `coffee-wood-${budget}`;
  const baseline = await load(fieldsDirectory, `${name}-correction.json`);
  const {
    art,
    geometry: g,
    width,
    height,
    inputWidth: w,
    inputHeight: h,
  } = baseline;
  const { assignments } = art.dotField;
  const sx = w / (width * g.pitch);
  const sy = h / (height * g.pitch);
  const fx = (x) => (x - g.left) * sx;
  const fy = (y) => (y - g.top) * sy;
  const red = (x, y) => redCodes.has(art.palette[assignments[y * w + x]]?.code);
  // Trace only the edge of the connected visible red body, seeded inside the saucer.
  const seed = 65 * w + 170;
  assert(red(170, 65));
  const region = new Set([seed]);
  const queue = [seed];
  for (const i of queue) {
    const x = i % w;
    const y = Math.floor(i / w);
    for (const [nx, ny] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      const next = ny * w + nx;
      if (
        nx < roi.left ||
        nx > roi.right ||
        ny < roi.top ||
        ny > roi.bottom ||
        region.has(next) ||
        !red(nx, ny)
      )
        continue;
      region.add(next);
      queue.push(next);
    }
  }
  const edge = new Map();
  const clippedRows = new Set();
  for (const i of region) {
    const x = i % w;
    const y = Math.floor(i / w);
    if (x === roi.right) clippedRows.add(y);
    edge.set(y, Math.max(edge.get(y) ?? 0, x + 1));
  }
  for (const row of clippedRows) edge.delete(row);
  const targetGap = (x, y) => {
    const row = Math.floor(y);
    const arc = edge.get(row);
    const blend = Math.max(0, y - row - 0.5);
    if (arc === undefined || x >= arc) return Infinity;
    return arc + ((edge.get(row + 1) ?? arc) - arc) * blend - x;
  };
  const local = (x, y) =>
    x >= roi.left && x <= roi.right && y >= roi.top && y <= roi.bottom;
  const diskFitsInk = (mark) => {
    const x = fx(mark.x);
    const y = fy(mark.y);
    const rx = (mark.diameter * sx) / 2;
    const ry = (mark.diameter * sy) / 2;
    for (let py = Math.floor(y - ry); py <= Math.floor(y + ry); py++) {
      for (let px = Math.floor(x - rx); px <= Math.floor(x + rx); px++) {
        const dx = Math.max(px - x, 0, x - px - 1) / rx;
        const dy = Math.max(py - y, 0, y - py - 1) / ry;
        if (dx * dx + dy * dy < 1 && assignments[py * w + px] !== mark.color)
          return false;
      }
    }
    return true;
  };
  const spacingSlack = (a, b) =>
    Math.hypot(a.x - b.x, a.y - b.y) -
    ((1.35 * (a.footprint + b.footprint)) / 2 + 1.2);
  const eligible = (mark, marks) => {
    const x = fx(mark.x);
    const y = fy(mark.y);
    const r = mark.footprint / 2;
    return (
      local(x, y) &&
      region.has(Math.floor(y) * w + Math.floor(x)) &&
      Math.floor((y * height) / h) * width + Math.floor((x * width) / w) ===
        mark.cell &&
      mark.x >= g.left + r &&
      mark.y >= g.top + r &&
      mark.x <= g.left + width * g.pitch - r &&
      mark.y <= g.top + height * g.pitch - r &&
      diskFitsInk(mark) &&
      marks.every(
        (other) => other.id === mark.id || spacingSlack(mark, other) >= 0.01,
      )
    );
  };

  const marks = baseline.marks.map((m) => ({ ...m }));
  const candidates = marks
    .map((mark, index) => {
      const x = fx(mark.x);
      const y = fy(mark.y);
      return {
        mark,
        index,
        gap: region.has(Math.floor(y) * w + Math.floor(x))
          ? targetGap(x, y)
          : Infinity,
      };
    })
    .filter(({ mark, gap }) => local(fx(mark.x), fy(mark.y)) && gap <= 5)
    .sort((a, b) => a.gap - b.gap || a.mark.id - b.mark.id);
  let advance = 0;
  const positions = {};
  for (const { mark, index, gap } of candidates) {
    let best;
    let bestScore = gap;
    for (let dy = -2; dy <= 2; dy += 0.25) {
      for (let dx = 0.25; dx <= 2; dx += 0.25) {
        if (Math.hypot(dx, dy) > 2) continue;
        const replacement = {
          ...mark,
          x: mark.x + dx / sx,
          y: mark.y + dy / sy,
        };
        const score =
          targetGap(fx(replacement.x), fy(replacement.y)) + 0.5 * Math.abs(dy);
        if (score >= bestScore - 0.125 || !eligible(replacement, marks))
          continue;
        best = replacement;
        bestScore = score;
      }
    }
    if (best) {
      marks[index] = best;
      positions[mark.id] = [best.x, best.y];
      advance += gap - targetGap(fx(best.x), fy(best.y));
    }
  }
  for (const mark of marks)
    if (positions[mark.id]) assert(eligible(mark, marks));
  const moved = marks.filter((mark) => positions[mark.id]);
  const minimumSlack = Math.min(
    ...moved.flatMap((mark) =>
      marks
        .filter((other) => other.id !== mark.id)
        .map((other) => spacingSlack(mark, other)),
    ),
  );
  console.log(
    `${budget}: ${moved.length}/${candidates.length} shifted, ${(advance / moved.length).toFixed(2)} detailed samples mean advance, ${minimumSlack.toFixed(3)} pt minimum safety margin`,
  );
  offsets[budget] = positions;
  if (replayDirectory) {
    const current = await load(replayDirectory, `${name}-correction.json`);
    assert.deepEqual(current, baseline);
    const actual = await load(replayDirectory, `${name}-arc-relocation.json`);
    assert.deepEqual(actual, { ...baseline, marks });
    let globalSlack = Infinity;
    for (const [index, mark] of actual.marks.entries()) {
      for (let other = 0; other < index; other++) {
        globalSlack = Math.min(
          globalSlack,
          spacingSlack(mark, actual.marks[other]),
        );
      }
    }
    assert(globalSlack >= 0, "A pair violates normal v3 spacing");
    console.log(
      `${budget}: ${globalSlack.toFixed(6)} pt minimum full-page v3 margin`,
    );
  }
}

const source = await readFile("src/free-dots.ts", "utf8");
const entry = "  return retained;";
assert.equal(source.split(entry).length, 2);
const replacement = `  // Measured research placement for the matching coffee proof only.
  const positions: Record<number, Record<number, [number, number]>> = ${JSON.stringify(offsets)};
  return retained.map((mark) => {
    const position = positions[s.colors]?.[mark.id];
    return position ? { ...mark, x: position[0], y: position[1] } : mark;
  });`;
await writeFile(
  join(outputDirectory, "free-dots.ts"),
  source.replace(entry, replacement),
);
await writeFile(
  join(outputDirectory, "arms.json"),
  JSON.stringify({
    "arc-relocation": {
      "free-dots.ts": resolve(outputDirectory, "free-dots.ts"),
    },
  }),
);
