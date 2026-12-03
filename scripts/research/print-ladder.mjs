import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { artworkPDF } from "./src/export.ts";
      export { geometry, printWarnings } from "./src/processing.ts";
      export { dotMarks } from "./src/dots.ts";
      export { defaults } from "./src/types.ts";
      export { default as palette } from "./src/palettes.json";
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "esm",
});
const { artworkPDF, geometry, printWarnings, dotMarks, defaults, palette } =
  await import(
    `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`
  );

const width = 60;
const height = 66;
const settings = {
  ...defaults,
  width: 8,
  height: 10,
  columns: width,
  colors: 12,
  dotLayout: "regular",
  stagger: false,
  diameter: 2.6,
  minDot: 2,
  guide: "letters",
};
const marker = palette.markers.find(
  ({ code, enabled }) => code === "32" && enabled,
);
assert.ok(marker, "The ladder needs enabled marker 32.");

const assignments = Array(width * height).fill(-1);
const labels = [];
const angles = [0, 30, 45, 90];
const panelWidth = 15;
for (const [column, angle] of angles.entries()) {
  const radians = (angle * Math.PI) / 180;
  const cos = angle === 90 ? 0 : Math.cos(radians);
  const sin = Math.sin(radians);
  for (const cells of [1, 2, 3]) {
    const left = column * panelWidth;
    const top = (cells - 1) * 14;
    labels.push({
      text: `${cells} cell${cells > 1 ? "s" : ""} / ${angle}°`,
      x: left,
      y: top,
    });
    for (let dy = -6; dy <= 6; dy++)
      for (let dx = -6; dx <= 6; dx++) {
        const along = dx * cos + dy * sin;
        const across = -dx * sin + dy * cos;
        if (
          Math.abs(along) <= 5 &&
          across >= -cells / 2 &&
          across < cells / 2
        ) {
          assignments[(top + 7 + dy) * width + left + 7 + dx] = 0;
        }
      }
  }
}

// Repeat a 4 x 4 ordered-dither tile across each 8 x 16 test patch.
const bayer = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
for (const [column, density] of [6.25, 25, 50, 75, 100].entries()) {
  const left = column * 12;
  labels.push({ text: `${density}% occupied`, x: left, y: 48 });
  let occupied = 0;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 8; x++)
      if (bayer[y % 4][x % 4] < (density * 16) / 100) {
        assignments[(50 + y) * width + left + 2 + x] = 0;
        occupied++;
      }
  assert.equal(occupied, (8 * 16 * density) / 100);
}

const art = {
  mode: "dots",
  width,
  height,
  palette: [marker],
  regions: [],
  assignments,
};
const project = {
  version: 1,
  id: "physical-print-ladder",
  title: "Physical print ladder | Synthetic",
  image: "",
  updated: 0,
  settings,
  palette,
  art,
  edits: {},
};
const g = geometry(settings, width, height);
assert.deepEqual(printWarnings(settings, art), []);
assert.ok(Math.abs((g.diameter * 25.4) / 72 - 2.6) < 1e-9);
assert.equal(
  dotMarks(art, settings, g).filter(({ cell }) => assignments[cell] >= 0)
    .length,
  assignments.filter((i) => i === 0).length,
);

const doc = await PDFDocument.load(
  await artworkPDF([project], false, false, false, true),
  { updateMetadata: false },
);
const page = doc.getPage(0);
assert.equal(doc.getPageCount(), 1);
assert.deepEqual(page.getSize(), { width: 576, height: 720 });

// Add captions only. Artwork, symbol legend, and ruler come from artworkPDF.
const font = await doc.embedFont(StandardFonts.Helvetica);
const ink = rgb(0.19, 0.24, 0.21);
for (const label of labels) {
  page.drawText(label.text, {
    x: g.left + label.x * g.pitch,
    y: g.height - g.top - label.y * g.pitch,
    size: 8,
    font,
    color: ink,
  });
}
page.drawText("Ordered-dither density steps", {
  x: g.left,
  y: g.height - g.top - 45.5 * g.pitch,
  size: 11,
  font,
  color: ink,
});
page.drawText(
  "Fill the symbols with marker 32. Check the ruler before coloring.",
  {
    x: g.left,
    y: 26,
    size: 8,
    font,
    color: ink,
  },
);
doc.setCreationDate(new Date(0));
doc.setModificationDate(new Date(0));

const output = process.argv[2] ?? "docs/research/print-ladder.pdf";
await writeFile(output, await doc.save());
console.log(
  `Wrote ${output} (576 × 720 pt, ${((g.pitch * 25.4) / 72).toFixed(3)} mm pitch)`,
);
