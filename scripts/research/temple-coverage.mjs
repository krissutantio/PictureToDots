import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";

const [regular, adaptive, close, output] = process.argv.slice(2);
assert(
  regular && adaptive && close && output,
  "Pass the regular, adaptive, close, and output directories.",
);
await mkdir(output, { recursive: true });
const bundle = await build({
  stdin: {
    contents: `
      export { shapeMask, averageMaskColors, cleanSpecks } from "./src/shape-mask.ts";
      export { processPixels, geometry } from "./src/processing.ts";
      export { dotMarks } from "./src/dots.ts";
      export { artworkPDF } from "./src/export.ts";
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
  plugins: [
    {
      name: "reuse-production-speck-cleanup",
      setup(plugin) {
        plugin.onLoad({ filter: /\/shape-mask\.ts$/ }, async ({ path }) => {
          const code = await readFile(path, "utf8");
          assert.equal(code.split("function cleanSpecks(").length, 2);
          return {
            contents: code.replace(
              "function cleanSpecks(",
              "export function cleanSpecks(",
            ),
            loader: "ts",
          };
        });
      },
    },
  ],
});
const {
  shapeMask,
  averageMaskColors,
  cleanSpecks,
  processPixels,
  geometry,
  dotMarks,
  artworkPDF,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
);
const palette = JSON.parse(await readFile("src/palettes.json", "utf8"));
const readFields = async (directory, id) =>
  JSON.parse(
    await readFile(join(directory, `${id}-12-threshold.json`), "utf8"),
  );

const summary = {};
for (const [id, path] of [
  ["situation-room", close],
  ["astronaut-full", regular],
  ["quest-pale-suit", adaptive],
]) {
  const baseline = await readFields(path, id);
  const {
    source,
    inputWidth: w,
    inputHeight: h,
    width: tw,
    height: th,
    settings,
  } = baseline;
  assert.equal(w, 4 * tw);
  assert.equal(h, 4 * th);
  const data = Uint8ClampedArray.from(source);
  const config = settings.shapeMask;
  assert.deepEqual(
    [
      config.mode,
      config.threshold,
      config.coverage,
      config.local,
      config.contrast,
      config.minSpeck,
    ],
    ["threshold", 0.42, 0.4, 0, 1, 2],
  );
  const coarseCell = (x, y) => Math.floor(y / 4) * tw + Math.floor(x / 4);
  const uncleaned = shapeMask(data, w, h, tw, th, { ...config, minSpeck: 0 });
  const support = new Uint8Array(tw * th);
  const channel = (i, k) =>
    255 + ((data[4 * i + k] - 255) * data[4 * i + 3]) / 255;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const ink =
        1 - Math.min(channel(i, 0), channel(i, 1), channel(i, 2)) / 255;
      if (ink < config.threshold) continue;
      let gradient = 0;
      for (let k = 0; k < 3; k++)
        gradient = Math.max(
          gradient,
          Math.abs(channel(i + 1, k) - channel(i - 1, k)),
          Math.abs(channel(i + w, k) - channel(i - w, k)),
        );
      if (gradient >= 18) support[coarseCell(x, y)]++;
    }
  const mask = Uint8Array.from(uncleaned, (on, i) =>
    Number(on || support[i] >= 2),
  );
  cleanSpecks(mask, tw, th, config.minSpeck);
  const baseMask = shapeMask(data, w, h, tw, th, config);
  assert.deepEqual(
    Array.from(baseMask),
    baseline.art.assignments.map((ink) => Number(ink >= 0)),
  );
  const colors = averageMaskColors(data, w, h, tw, th);

  function generate(occupancy, settings, markers, useDetail = false) {
    const art = processPixels(data, tw, th, settings, markers, undefined, {
      occupancy,
      colors,
    });
    if (useDetail) {
      const expandedCells = Array.from({ length: w * h }, (_, i) =>
        coarseCell(i % w, Math.floor(i / w)),
      );
      art.dotField = {
        width: w,
        height: h,
        assignments: expandedCells.map((cell) => art.assignments[cell]),
        shapeMaskV1: expandedCells.map((cell) => occupancy[cell]),
      };
    }
    const g = geometry(settings, tw, th);
    const marks = dotMarks(art, settings, g).flatMap((mark) => {
      const color = mark.color ?? art.assignments[mark.cell];
      return color < 0 ? [] : [{ ...mark, color }];
    });
    return { art, marks, geometry: g };
  }
  const reproduced = generate(
    baseMask,
    settings,
    palette.markers,
    !!baseline.art.dotField,
  );
  assert.deepEqual(reproduced.art, baseline.art, id);
  assert.deepEqual(reproduced.marks, baseline.marks, id);
  assert.deepEqual(reproduced.geometry, baseline.geometry, id);
  const { adaptive: _adaptive, ...regularConfig } = config;
  const regularSettings = {
    ...settings,
    dotLayout: "regular",
    shapeMask: regularConfig,
  };
  const fixedInks = baseline.art.palette;
  const regularBase = generate(baseMask, regularSettings, fixedInks);
  const candidate = generate(mask, regularSettings, fixedInks);
  assert.deepEqual(regularBase.art.palette, candidate.art.palette);
  const candidateById = new Map(candidate.marks.map((mark) => [mark.id, mark]));
  for (const mark of regularBase.marks)
    assert.deepEqual(
      candidateById.get(mark.id),
      mark,
      `${id} changed a baseline regular mark`,
    );
  assert.deepEqual(candidate.geometry, regularBase.geometry);
  const added = Array.from(mask).flatMap((on, i) =>
    on && !baseMask[i] ? [i] : [],
  );
  assert(baseMask.every((on, i) => !on || mask[i]));
  const addedSet = new Set(added);
  const roi = [16, 19, 21, 24];
  const inTemple = (i) =>
    i % tw >= roi[0] &&
    Math.floor(i / tw) >= roi[1] &&
    i % tw < roi[2] &&
    Math.floor(i / tw) < roi[3];
  const diagnosticRoi = {
    "situation-room": [64, 76, 84, 96],
    "astronaut-full": [88, 44, 124, 88],
    "quest-pale-suit": [36, 180, 92, 244],
  }[id];
  const inDiagnosticRoi = (i) => {
    const x = (i % tw) * 4 + 2;
    const y = Math.floor(i / tw) * 4 + 2;
    return (
      x >= diagnosticRoi[0] &&
      y >= diagnosticRoi[1] &&
      x < diagnosticRoi[2] &&
      y < diagnosticRoi[3]
    );
  };
  summary[id] = {
    dotLayout: regularSettings.dotLayout,
    maskOn: [
      baseMask.reduce((sum, on) => sum + on, 0),
      mask.reduce((sum, on) => sum + on, 0),
    ],
    addedCenters: candidate.marks.filter((mark) => addedSet.has(mark.cell))
      .length,
    marks: [regularBase.marks.length, candidate.marks.length],
    fixedInks: fixedInks.map(({ code }) => code),
    roi: {
      sourceBox: diagnosticRoi,
      marks: [regularBase, candidate].map(
        ({ marks }) =>
          marks.filter((mark) => inDiagnosticRoi(mark.cell)).length,
      ),
    },
    ...(id === "situation-room"
      ? {
          templeAdded: added.filter(inTemple).map((i) => ({
            x: i % tw,
            y: Math.floor(i / tw),
            support: support[i],
          })),
          templeCenters: candidate.marks
            .filter((mark) => inTemple(mark.cell) && addedSet.has(mark.cell))
            .map(({ cell, color }) => ({
              cell,
              code: candidate.art.palette[color].code,
            })),
        }
      : {}),
  };
  await writeFile(
    join(output, `${id}.json`),
    JSON.stringify({
      ...baseline,
      ...regularBase,
      settings: regularSettings,
      candidate,
      added,
    }),
  );
  await writeFile(
    join(output, `${id}.pdf`),
    await artworkPDF([
      {
        title: `${id} — threshold`,
        settings: regularSettings,
        art: regularBase.art,
        palette,
        edits: {},
      },
      {
        title: `${id} — gradient-gated lower coverage`,
        settings: regularSettings,
        art: candidate.art,
        palette,
        edits: {},
      },
    ]),
  );
}
await writeFile(
  join(output, "summary.json"),
  `${JSON.stringify(summary, null, 2)}\n`,
);
console.log(JSON.stringify(summary, null, 2));
