import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

// Run alongside npm run dev. Each optional arm overlays a full module by name.
// Example --arms manifest.json with {"candidate":{"free-dots.ts":"/tmp/free-dots.ts"}}.
// Use --baseline with a frozen src directory to compare across production edits.
// Use --page WxH to change the physical artwork area while reusing the 5×7 crop.
const { values } = parseArgs({
  options: {
    baseline: { type: "string", default: "src" },
    arms: { type: "string" },
    output: {
      type: "string",
      default: join(tmpdir(), "picturetodots-recognition"),
    },
    only: { type: "string", multiple: true },
    budget: { type: "string", multiple: true },
    page: { type: "string", default: "5x7" },
    fields: { type: "boolean" },
  },
});
const cropPage = { width: 5, height: 7 };
const dimensions = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i.exec(values.page);
assert(dimensions, "Use --page WIDTHxHEIGHT in inches (for example 8.5x11)");
const [, width, height] = dimensions.map(Number);
assert(
  width >= 3 && width <= 12 && height >= 3 && height <= 17,
  "Use a width of 3–12 in and a height of 3–17 in",
);
const proofPage = { width, height };
const fixtures = [
  ["astronaut-close", "astronaut.png", { cx: 0.435, cy: 0.28, zoom: 1.86 }],
  ["astronaut-full", "astronaut.png"],
  [
    "astronaut-glasses-synthetic",
    "astronaut.png",
    { cx: 0.435, cy: 0.28, zoom: 1.86 },
  ],
  [
    "astronaut-glasses-thin",
    "astronaut.png",
    { cx: 0.435, cy: 0.28, zoom: 1.86 },
  ],
  [
    "sideways-pair",
    "astronaut.png",
    { cx: 0.5, cy: 0.5, zoom: 0.8, allowOutside: true },
  ],
  ["cat", "chelsea.png"],
  ["rocket", "rocket.jpg"],
];
const budgets = (values.budget || ["12", "60"]).map(Number);
assert(budgets.every((n) => Number.isInteger(n) && n >= 1 && n <= 60));
const selected = fixtures.filter(
  ([id]) => values.only?.includes(id) ?? id !== "astronaut-glasses-thin",
);
assert(selected.length, "No matching fixtures");
const arms = values.arms ? JSON.parse(await readFile(values.arms, "utf8")) : {};
assert(!Object.hasOwn(arms, "baseline"), "The baseline arm name is reserved");
const variants = Object.entries({ baseline: {}, ...arms });
const palette = JSON.parse(await readFile("src/palettes.json", "utf8"));
const output = resolve(values.output);
const origin = "http://127.0.0.1:5173";
await mkdir(output, { recursive: true });
await mkdir("test-results", { recursive: true });
const sandbox = await mkdtemp("test-results/recognition-modules-");
let browser;
try {
  for (const [arm, modules] of variants) {
    assert(/^[a-z0-9][-a-z0-9]*$/i.test(arm), `Invalid arm name ${arm}`);
    const destination = join(sandbox, arm);
    await cp(values.baseline, destination, { recursive: true });
    for (const [file, source] of Object.entries(modules)) {
      assert(
        file === basename(file) && file.endsWith(".ts"),
        `Invalid module ${file}`,
      );
      await cp(source, join(destination, file), { force: true });
    }
  }
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1240, height: 850 },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  const external = [];
  await page.context().route(/^http/, (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    external.push(url.href);
    return route.abort();
  });
  await page.route(`${origin}/recognition-proof`, (route) =>
    route.fulfill({ contentType: "text/html", body: recognitionPage() }),
  );
  await page.goto(`${origin}/recognition-proof`);
  const baseline = `/${sandbox}/baseline`;
  const summary = {
    settings: { ...proofPage, columns: 60, minDot: 2, diameter: 3.2 },
    cropPage,
    baseline: resolve(values.baseline),
    arms,
    cases: [],
    external,
  };
  for (const [
    id,
    filename,
    framing = { cx: 0.5, cy: 0.5, zoom: 1 },
  ] of selected) {
    const mime = filename.endsWith(".jpg") ? "image/jpeg" : "image/png";
    const source = `data:${mime};base64,${(await readFile(join("tests/fixtures", filename))).toString("base64")}`;
    const detection = await page.evaluate(prepareFixture, {
      id,
      source,
      framing,
      baseline,
      palette,
      cropPage,
    });
    const expectedFaces =
      id === "sideways-pair" ? 2 : id.startsWith("astronaut") ? 1 : 0;
    assert.equal(detection.status, "ready", detection.message);
    assert.equal(detection.faces.length, expectedFaces, `${id} face count`);
    for (const budget of budgets) {
      const proof = `${id}-${budget}`;
      await page.evaluate(startProof, { proof, budget, proofPage });
      const result = { id, filename, framing, budget, detection, results: {} };
      for (const [arm] of variants) {
        const { measurements, fields } = await page.evaluate(runArm, {
          moduleRoot: `/${sandbox}/${arm}`,
          arm,
          includeFields: values.fields,
        });
        result.results[arm] = measurements;
        if (fields)
          await writeFile(
            join(output, `${proof}-${arm}.json`),
            JSON.stringify(fields),
          );
        console.log(
          `${proof} ${arm}: ${measurements.marks} marks, ${measurements.face.map((f) => f.marks).join("/") || "no"} in face boxes, ${measurements.gapMm.toFixed(2)} mm closest gap`,
        );
      }
      await page
        .locator("main")
        .screenshot({ path: join(output, `${proof}.png`) });
      await page.evaluate(() =>
        document.querySelector("main").classList.add("dots-only"),
      );
      await page
        .locator("main")
        .screenshot({ path: join(output, `${proof}-dots.png`) });
      summary.cases.push(result);
    }
  }
  assert.deepEqual(external, [], "Unexpected outbound HTTP requests");
  await writeFile(
    join(output, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  console.log(output);
} finally {
  await browser?.close();
  await rm(sandbox, { recursive: true, force: true });
}

async function prepareFixture({
  id,
  source,
  framing,
  baseline,
  palette,
  cropPage,
}) {
  const { analyzeSource } = await import("/src/analysis.ts");
  const { prepareInput } = await import(`${baseline}/input.ts`);
  const { defaults } = await import(`${baseline}/types.ts`);
  let image = source;
  if (id === "sideways-pair") {
    const photo = new Image();
    photo.src = source;
    await photo.decode();
    const pair = document.createElement("canvas");
    pair.width = 512;
    pair.height = 288;
    const p = pair.getContext("2d");
    p.drawImage(photo, 125, 0, 230, 260, 0, 0, 256, 288);
    p.drawImage(photo, 125, 0, 230, 260, 256, 0, 256, 288);
    const sideways = document.createElement("canvas");
    sideways.width = pair.height;
    sideways.height = pair.width;
    const s = sideways.getContext("2d");
    s.translate(sideways.width, 0);
    s.rotate(Math.PI / 2);
    s.drawImage(pair, 0, 0);
    image = sideways.toDataURL();
  }
  let analysis = await analyzeSource(
    image,
    new AbortController().signal,
    () => {},
  );
  const syntheticGlasses = id.startsWith("astronaut-glasses-");
  if (syntheticGlasses) {
    const photo = new Image();
    photo.src = image;
    await photo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = photo.width;
    canvas.height = photo.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(photo, 0, 0);
    const face = analysis.faces[0];
    const centers = face.groups.eyes.map((points) => ({
      x:
        (points.reduce((sum, p) => sum + p.x, 0) / points.length) *
        canvas.width,
      y:
        (points.reduce((sum, p) => sum + p.y, 0) / points.length) *
        canvas.height,
    }));
    ctx.strokeStyle = "#242424";
    const lineScale = id === "astronaut-glasses-thin" ? 0.0125 : 0.025;
    ctx.lineWidth = face.box.width * canvas.width * lineScale;
    const rx = face.box.width * canvas.width * 0.21,
      ry = face.box.height * canvas.height * 0.11;
    for (const p of centers) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(centers[0].x + rx, centers[0].y);
    ctx.lineTo(centers[1].x - rx, centers[1].y);
    ctx.stroke();
    image = canvas.toDataURL();
    analysis = await analyzeSource(
      image,
      new AbortController().signal,
      () => {},
    );
  }
  const project = {
    version: 1,
    id,
    title: id,
    image,
    framing: { allowOutside: false, ...framing },
    analysis,
    settings: {
      ...defaults,
      priority: "Subject Silhouette",
      ...cropPage,
      columns: 60,
      minDot: 2,
      diameter: 3.2,
      colors: 60,
      dotLayout: "adaptive",
      dotLayoutVersion: 3,
    },
    palette,
    edits: {},
    updated: 0,
  };
  if (id !== "sideways-pair" && !syntheticGlasses) {
    project.originalFile = {
      name: id,
      type: source.slice(5, source.indexOf(";")),
      data: source,
    };
  }
  const input = await prepareInput(project);
  const digest = async (bytes) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  const sourceSha256 = {
    baseline: await digest(input.baselineData),
    detail: await digest(input.data),
  };
  window.researchFixture = { project, input };
  return {
    status: analysis.modelStatus,
    kind: analysis.kind,
    method: analysis.method,
    message: analysis.message,
    faces: analysis.faces.map(({ box }) => box),
    rect: input.rect,
    sampling: [input.width, input.height, input.inputWidth, input.inputHeight],
    sourceSha256,
  };
}

function startProof({ proof, budget, proofPage }) {
  const { project, input } = window.researchFixture;
  Object.assign(project.settings, proofPage, { colors: budget });
  const main = document.querySelector("main");
  main.className = "";
  main.replaceChildren(
    Object.assign(document.createElement("h1"), { textContent: proof }),
  );
  const context = document.createElement("div");
  context.className = "row";
  window.panel(
    context,
    "Accepted crop",
    input.data,
    input.inputWidth,
    input.inputHeight,
  );
  main.append(context);
  const caption = document.createElement("p");
  caption.textContent = `${proofPage.width} × ${proofPage.height} in · 60 columns · 2–3.2 mm dots · enabled Maui chart-estimate palette`;
  main.append(caption);
  const rows = document.createElement("div");
  rows.className = "arms";
  main.append(rows);
}

async function runArm({ moduleRoot, arm, includeFields }) {
  const { project, input } = window.researchFixture;
  const { featurePrepare } = await import(`${moduleRoot}/features.ts`);
  const { dotMarks } = await import(`${moduleRoot}/dots.ts`);
  const { geometry } = await import(`${moduleRoot}/processing.ts`);
  const { validateProject } = await import(`${moduleRoot}/storage.ts`);
  const { rgb } = await import(`${moduleRoot}/color.ts`);
  const { width, height, inputWidth: w, inputHeight: h, rect, data } = input;
  const { analysis, settings, palette } = project;
  const ensure = (condition, summary) => {
    if (!condition)
      throw Error(`${project.id} ${settings.colors} ${arm}: ${summary}`);
  };
  const prepared = featurePrepare(
    data,
    w,
    h,
    width,
    height,
    settings,
    analysis,
    [],
    rect,
  );
  const start = performance.now();
  const art = await new Promise((resolve, reject) => {
    const worker = new Worker(`${moduleRoot}/processor.worker.ts`, {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      data.error ? reject(Error(data.error)) : resolve(data.art);
    };
    worker.onerror = ({ message }) => {
      worker.terminate();
      reject(Error(message));
    };
    worker.postMessage({
      ...input,
      settings,
      markers: palette.markers,
      analysis,
      strokes: [],
    });
  });
  const workerMs = performance.now() - start;
  const field = art.dotField;
  const g = geometry(settings, art.width, art.height);
  const packStart = performance.now();
  const marks = dotMarks(art, settings, g);
  const packingMs = performance.now() - packStart;
  const conversion = 72 / 25.4;
  const pageWidth = art.width * g.pitch;
  const pageHeight = art.height * g.pitch;
  ensure(
    art.width === width &&
      art.height === height &&
      field.width === w &&
      field.height === h,
    "sampling dimensions changed",
  );
  ensure(
    art.palette.length <= settings.colors &&
      art.palette.every((marker) =>
        palette.markers.some(
          (m) => m.enabled && m.id === marker.id && m.hex === marker.hex,
        ),
      ),
    "ineligible palette",
  );
  ensure(
    new Set(marks.map((m) => m.id)).size === marks.length,
    "duplicate mark IDs",
  );
  let gap = Infinity;
  let inkArea = 0;
  for (const [i, mark] of marks.entries()) {
    const x = mark.x - g.left;
    const y = mark.y - g.top;
    const footprint = mark.footprint / 2;
    const radius = mark.diameter / 2;
    const u = (x / pageWidth) * w;
    const v = (y / pageHeight) * h;
    const rx = (radius / pageWidth) * w;
    const ry = (radius / pageHeight) * h;
    ensure(
      [x, y, radius, footprint].every(Number.isFinite),
      "non-finite geometry",
    );
    ensure(
      mark.color >= 0 &&
        mark.color < art.palette.length &&
        mark.color === field.assignments[Math.floor(v) * w + Math.floor(u)],
      "mark ink differs from field center",
    );
    ensure(
      radius * 2 >= settings.minDot * conversion - 1e-8 &&
        radius * 2 <= settings.diameter * conversion + 1e-8,
      "diameter outside physical bounds",
    );
    ensure(
      x >= footprint &&
        y >= footprint &&
        x + footprint <= pageWidth &&
        y + footprint <= pageHeight,
      "artwork overflow",
    );
    for (
      let py = Math.max(0, Math.floor(v - ry));
      py <= Math.min(h - 1, Math.floor(v + ry));
      py++
    ) {
      for (
        let px = Math.max(0, Math.floor(u - rx));
        px <= Math.min(w - 1, Math.floor(u + rx));
        px++
      ) {
        const dx = Math.max(px - u, 0, u - px - 1) / rx;
        const dy = Math.max(py - v, 0, v - py - 1) / ry;
        if (dx * dx + dy * dy < 1)
          ensure(field.assignments[py * w + px] >= 0, "ink crosses paper");
      }
    }
    for (let j = 0; j < i; j++) {
      const other = marks[j];
      gap = Math.min(
        gap,
        Math.hypot(mark.x - other.x, mark.y - other.y) -
          (mark.footprint + other.footprint) / 2,
      );
    }
    inkArea += Math.PI * radius ** 2;
  }
  ensure(
    gap >= 0.45 * conversion - 1e-8,
    "mark or glyph violates reference whitespace",
  );
  const backup = JSON.parse(JSON.stringify({ ...project, art }));
  ensure(validateProject(backup), "backup validation failed");
  ensure(
    backup.image === project.image &&
      backup.originalFile?.data === project.originalFile?.data,
    "backup changed source bytes",
  );
  ensure(
    JSON.stringify(dotMarks(backup.art, backup.settings, g)) ===
      JSON.stringify(marks),
    "backup changed placement",
  );

  const rgba = (assignments) => {
    const inks = art.palette.map((m) => rgb(m.hex));
    const output = new Uint8ClampedArray(assignments.length * 4);
    for (const [i, color] of assignments.entries()) {
      output.set(inks[color] || [255, 255, 255], i * 4);
      output[i * 4 + 3] = 255;
    }
    return output;
  };
  const dots = document.createElement("canvas");
  dots.width = w * 3;
  dots.height = h * 3;
  const ctx = dots.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, dots.width, dots.height);
  ctx.scale(dots.width / pageWidth, dots.height / pageHeight);
  for (const mark of marks) {
    ctx.beginPath();
    ctx.arc(mark.x - g.left, mark.y - g.top, mark.diameter / 2, 0, 2 * Math.PI);
    ctx.fillStyle = art.palette[mark.color].hex;
    ctx.fill();
  }
  const filled = rgba(field.assignments);
  const row = document.createElement("section");
  row.className = "row arm";
  row.append(Object.assign(document.createElement("h2"), { textContent: arm }));
  window.panel(row, "Prepared tones", prepared.detailData, w, h);
  window.panel(
    row,
    "60-column assignments",
    rgba(art.assignments),
    width,
    height,
  );
  window.panel(row, "Detailed assignments", filled, w, h);
  window.panel(row, "Packed dots", dots);
  document.querySelector(".arms").append(row);

  const face = analysis.faces.map(({ box }) => {
    const left = (box.x - rect.x) / rect.width;
    const right = left + box.width / rect.width;
    const top = (box.y - rect.y) / rect.height;
    const bottom = top + box.height / rect.height;
    const includes = (u, v) => u >= left && u < right && v >= top && v < bottom;
    let count = 0;
    let paper = 0;
    let preparedShift = 0;
    let assignmentShift = 0;
    const luma = (d, i) =>
      d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!includes((x + 0.5) / w, (y + 0.5) / h)) continue;
        const cell = y * w + x;
        const offset = cell * 4;
        count++;
        if (field.assignments[cell] < 0) paper++;
        preparedShift += Math.abs(
          luma(data, offset) - luma(prepared.detailData, offset),
        );
        assignmentShift += Math.abs(
          luma(prepared.detailData, offset) - luma(filled, offset),
        );
      }
    }
    return {
      marks: marks.filter((m) =>
        includes((m.x - g.left) / pageWidth, (m.y - g.top) / pageHeight),
      ).length,
      assignedPaper: count ? paper / count : null,
      meanPreparedLumaShift: count ? preparedShift / count : null,
      meanAssignmentLumaShift: count ? assignmentShift / count : null,
    };
  });
  return {
    measurements: {
      marks: marks.length,
      face,
      artworkInches: [pageWidth / 72, pageHeight / 72],
      diameterMm: [
        Math.min(...marks.map((m) => m.diameter)) / conversion,
        Math.max(...marks.map((m) => m.diameter)) / conversion,
      ],
      gapMm: gap / conversion,
      inkCoverage: inkArea / (pageWidth * pageHeight),
      paperFraction:
        field.assignments.filter((c) => c < 0).length /
        field.assignments.length,
      palette: art.palette.map(({ code, hex }) => [code, hex]),
      workerMs,
      packingMs,
    },
    fields: includeFields
      ? {
          settings,
          rect,
          geometry: g,
          width,
          height,
          inputWidth: w,
          inputHeight: h,
          art,
          marks,
          source: Array.from(data),
          prepared: Array.from(prepared.detailData),
        }
      : undefined,
  };
}

// Browser helpers are served on the same localhost origin as the production modules.
function recognitionPage() {
  return `<!doctype html><html><head><title>Recognition proof</title><style>
* { box-sizing: border-box; } body { margin: 0; background: #e7e9e7; color: #222; font: 15px system-ui, sans-serif; }
main { padding: 20px; max-width: 1240px; } h1 { font-size: 24px; margin: 0 0 12px; }
h2 { font-size: 16px; margin: 0; grid-column: 1 / -1; } p { margin: 10px 0 20px; }
.row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 14px; align-items: start; }
.arm { border-top: 1px solid #adb4af; padding: 12px 0; } figure { margin: 0; }
figcaption { padding-bottom: 4px; } canvas { width: 100%; display: block; }
.dots-only .arms { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
.dots-only .arm { display: block; } .dots-only h2 { margin-bottom: 6px; }
.dots-only .arm figure:not(:last-child) { display: none; }
</style></head><body><main></main><script>
window.panel = (parent, title, data, w, h) => {
  const figure = document.createElement('figure');
  const caption = document.createElement('figcaption');
  caption.textContent = title;
  const canvas = data instanceof HTMLCanvasElement ? data : document.createElement('canvas');
  if (canvas !== data) {
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
    if (w <= 60) canvas.style.imageRendering = 'pixelated';
  }
  figure.append(caption, canvas);
  parent.append(figure);
  return figure;
};
</script></body></html>`;
}
