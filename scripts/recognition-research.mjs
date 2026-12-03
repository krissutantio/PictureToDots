import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

// Run alongside npm run dev. Each optional arm overlays a full module by name.
// Example --arms manifest.json with {"candidate":{"free-dots.ts":"/tmp/free-dots.ts"}}.
// Use --baseline with a frozen src directory to compare across production edits.
// Use --page WxH to change physical area, and --crop-page WxH to override the 5×7 source framing.
// Brush proof recipe (no stroke versus fixture-specific stroke, with print exports):
// node scripts/recognition-research.mjs --brush --budget 12 --budget 60 --page 8x10
// Add --arms to apply the identical stroke while comparing isolated replacements.
// The untouched astronaut flag and cat are public-photo cases. The thin glasses,
// recolored jacket, and patterned shelf are synthetic modifications of astronaut.png.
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
    "crop-page": { type: "string", default: "5x7" },
    fields: { type: "boolean" },
    print: { type: "boolean" },
    "per-face": { type: "boolean" },
    "eyewear-preserve": { type: "boolean" },
    "eyewear-close-crop": { type: "boolean" },
    "shape-mask": { type: "string" },
    "subject-aware-dither": { type: "boolean" },
    brush: { type: "boolean" },
  },
});
const parsePage = (option) => {
  const value = values[option];
  const dimensions = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i.exec(value);
  assert(
    dimensions,
    `Use --${option} WIDTHxHEIGHT in inches (for example 8.5x11)`,
  );
  const [, width, height] = dimensions.map(Number);
  assert(
    width >= 3 && width <= 12 && height >= 3 && height <= 17,
    "Use a width of 3–12 in and a height of 3–17 in",
  );
  return { width, height };
};
const cropPage = parsePage("crop-page");
const proofPage = parsePage("page");
const maskLayout = values["shape-mask"];
const subjectAwareDither = values["subject-aware-dither"];
if (subjectAwareDither)
  assert(maskLayout, "Use --subject-aware-dither with --shape-mask");
if (maskLayout)
  assert(
    ["regular", "adaptive"].includes(maskLayout) &&
      !values.brush &&
      !values["per-face"] &&
      !values.arms &&
      values.baseline === "src",
    "Use --shape-mask regular|adaptive without brush, per-face or overlay arms",
  );
const maskFixtures = new Set([
  "astronaut-full",
  "cat",
  "rocket",
  "coffee-wood",
  "quest-pale-suit",
  "situation-room",
  "apollo11-crew",
]);
const fixtures = [
  ["astronaut-close", "astronaut.png", { cx: 0.435, cy: 0.28, zoom: 1.86 }],
  ["astronaut-full", "astronaut.png"],
  ["astronaut-wall", "astronaut.png"],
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
  ["situation-room", "situation-room.jpg"],
  ["apollo11-crew", "apollo11-crew.jpg", { cx: 0.5, cy: 0.47, zoom: 1 }],
  ["quest-pale-suit", "quest-pale-suit.jpg", { cx: 0.43, cy: 0.5, zoom: 1 }],
  ["cat", "chelsea.png"],
  ["coffee-wood", "coffee.png"],
  ["rocket", "rocket.jpg"],
  ["astronaut-white-jacket-synthetic", "astronaut.png"],
  ["astronaut-colorful-clutter-synthetic", "astronaut.png"],
];
const budgets = (values.budget || ["12", "60"]).map(Number);
assert(budgets.every((n) => Number.isInteger(n) && n >= 1 && n <= 60));
const explicitBrushFixtures = new Set(["astronaut-wall", "coffee-wood"]);
const brushFixtures = new Set([
  ...explicitBrushFixtures,
  "astronaut-full",
  "astronaut-glasses-thin",
  "cat",
  "astronaut-white-jacket-synthetic",
  "astronaut-colorful-clutter-synthetic",
]);
const brushOnlyFixtures = new Set([
  ...explicitBrushFixtures,
  "astronaut-glasses-thin",
  "astronaut-white-jacket-synthetic",
  "astronaut-colorful-clutter-synthetic",
]);
const selected = fixtures.filter(
  ([id]) =>
    values.only?.includes(id) ??
    (maskLayout
      ? maskFixtures.has(id)
      : values.brush
        ? !explicitBrushFixtures.has(id) && brushFixtures.has(id)
        : !["apollo11-crew", "situation-room"].includes(id) &&
          id !== "quest-pale-suit" &&
          !brushOnlyFixtures.has(id)),
);
assert(selected.length, "No matching fixtures");
if (values["per-face"])
  assert(
    selected.length === 1 &&
      ["sideways-pair", "apollo11-crew", "situation-room"].includes(
        selected[0][0],
      ) &&
      !values.brush &&
      !values.arms &&
      values.baseline === "src",
    "Use --per-face with exactly one per-face fixture and without brush or overlay arms",
  );
if (values["eyewear-preserve"])
  assert(
    values["per-face"] && selected[0][0] === "situation-room",
    "Use --eyewear-preserve with --per-face --only situation-room",
  );
if (values["eyewear-close-crop"])
  assert(
    values["eyewear-preserve"] ||
      (maskLayout &&
        selected.length === 1 &&
        selected[0][0] === "situation-room"),
    "Use --eyewear-close-crop with a Situation Room Preserve or Shape mask proof",
  );
if (values.brush) {
  for (const id of values.only ?? []) {
    assert(brushFixtures.has(id), `No brush stroke defined for ${id}`);
  }
}
const arms = values.arms ? JSON.parse(await readFile(values.arms, "utf8")) : {};
const reservedNames = values.brush
  ? ["baseline", "control", "correction"]
  : ["baseline"];
for (const name of reservedNames) {
  assert(!Object.hasOwn(arms, name), `The ${name} arm name is reserved`);
}
const variants = Object.entries({ baseline: {}, ...arms });
const proofArms = maskLayout
  ? (subjectAwareDither
      ? ["dither", "subject-aware-dither"]
      : ["baseline", "threshold", "dither"]
    ).map((arm) => [arm, "baseline"])
  : values["per-face"]
    ? [
        ["baseline", "baseline"],
        ...(selected[0][0] === "sideways-pair"
          ? [
              ["upper-original", "baseline"],
              ["lower-original", "baseline"],
            ]
          : selected[0][0] === "situation-room"
            ? [
                [
                  values["eyewear-preserve"]
                    ? "glasses-preserve"
                    : "unframed-original",
                  "baseline",
                ],
                ["glasses-original", "baseline"],
              ]
            : [
                ["left-original", "baseline"],
                ["right-original", "baseline"],
              ]),
      ]
    : values.brush
      ? [
          ["control", "baseline"],
          ["correction", "baseline"],
          ...Object.keys(arms).map((arm) => [arm, arm]),
        ]
      : variants.map(([arm]) => [arm, arm]);
const palette = JSON.parse(await readFile("src/palettes.json", "utf8"));
const output = resolve(values.output);
const origin = "http://127.0.0.1:5173";
await mkdir(output, { recursive: true });
let sandbox;
if (!values["per-face"] && !maskLayout) {
  await mkdir("test-results", { recursive: true });
  sandbox = await mkdtemp("test-results/recognition-modules-");
}
const moduleRoot = (arm) => (sandbox ? `/${sandbox}/${arm}` : "/src");
let browser;
try {
  for (const [arm, modules] of sandbox ? variants : []) {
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
  const baseline = moduleRoot("baseline");
  const summary = {
    settings: {
      ...proofPage,
      columns: 60,
      minDot: 2,
      diameter: maskLayout ? 2.6 : 3.2,
    },
    maskLayout,
    ...(subjectAwareDither ? { backgroundDotReduction: 35 } : {}),
    cropPage,
    baseline: resolve(values.baseline),
    arms,
    cases: [],
    external,
  };
  for (const [
    id,
    filename,
    defaultFraming = { cx: 0.5, cy: 0.5, zoom: 1 },
  ] of selected) {
    const framing = values["eyewear-close-crop"]
      ? { cx: 0.79, cy: 0.27, zoom: 2.5 }
      : defaultFraming;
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
      id === "sideways-pair"
        ? 2
        : id === "apollo11-crew"
          ? 3
          : id.startsWith("astronaut")
            ? 1
            : 0;
    assert.equal(detection.status, "ready", detection.message);
    if (id === "situation-room")
      assert(
        detection.faces.length >= 2,
        `${id} requires at least two detected faces`,
      );
    else
      assert.equal(detection.faces.length, expectedFaces, `${id} face count`);
    for (const budget of budgets) {
      const proof = `${id}-${budget}`;
      await page.evaluate(startProof, {
        proof,
        budget,
        proofPage,
        showPreserveStroke: values["eyewear-preserve"],
        maskLayout,
        subjectAwareDither,
      });
      const result = { id, filename, framing, budget, detection, results: {} };
      for (const [arm, modules] of proofArms) {
        const { measurements, fields, pdf } = await page.evaluate(runArm, {
          moduleRoot: moduleRoot(modules),
          arm,
          brush:
            (values.brush && arm !== "control") || arm === "glasses-preserve",
          perFace: values["per-face"] && arm.endsWith("-original"),
          exportPrint:
            values.brush || values.print || values["per-face"] || !!maskLayout,
          includeFields: values.fields,
          maskLayout,
          subjectAwareDither,
        });
        result.results[arm] = measurements;
        if (pdf)
          await writeFile(
            join(output, `${proof}-${arm}.pdf`),
            Uint8Array.from(pdf),
          );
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
  if (sandbox) await rm(sandbox, { recursive: true, force: true });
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
  if (id === "apollo11-crew" || id === "situation-room") {
    const photo = new Image();
    photo.src = source;
    await photo.decode();
    const crop = document.createElement("canvas");
    const [left, top, width, height] =
      id === "apollo11-crew" ? [170, 100, 926, 590] : [390, 45, 300, 335];
    crop.width = width;
    crop.height = height;
    crop
      .getContext("2d")
      .drawImage(photo, left, top, width, height, 0, 0, width, height);
    image = crop.toDataURL();
  }
  let analysis = await analyzeSource(
    image,
    new AbortController().signal,
    () => {},
  );
  let strokes;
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
    strokes = centers.map((p) => ({
      value: 1,
      radius: 0.012,
      points: Array.from({ length: 25 }, (_, i) => {
        const angle = (i / 24) * Math.PI * 2;
        return {
          x: (p.x + Math.cos(angle) * rx) / canvas.width,
          y: (p.y + Math.sin(angle) * ry) / canvas.height,
        };
      }),
    }));
    strokes.push({
      value: 1,
      radius: 0.012,
      points: [
        {
          x: (centers[0].x + rx) / canvas.width,
          y: centers[0].y / canvas.height,
        },
        {
          x: (centers[1].x - rx) / canvas.width,
          y: centers[1].y / canvas.height,
        },
      ],
    });
    image = canvas.toDataURL();
    analysis = await analyzeSource(
      image,
      new AbortController().signal,
      () => {},
    );
  }
  const stroke = (value, radius, points) => ({
    value,
    radius,
    points: points.map(([x, y]) => ({ x: x / 512, y: y / 512 })),
  });
  if (id === "astronaut-white-jacket-synthetic") {
    const photo = new Image();
    photo.src = image;
    await photo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(photo, 0, 0);
    // Convert the measured orange cloth pixels to pale tonal clothing, keeping
    // source shading and actual seams. The portrait itself is public; the color is synthetic.
    const garment = ctx.getImageData(0, 208, 365, 304);
    for (let i = 0; i < garment.data.length; i += 4) {
      const [r, g, b] = garment.data.subarray(i, i + 3);
      const mask = Math.min(
        1,
        Math.max(0, (r - g - 24) / 26),
        Math.max(0, (g - b - 8) / 16),
      );
      const tone = 218 + (r * 0.21 + g * 0.72 + b * 0.07) * 0.16;
      garment.data[i] = r * (1 - mask) + tone * mask;
      garment.data[i + 1] = g * (1 - mask) + tone * mask;
      garment.data[i + 2] = b * (1 - mask) + (tone - 3) * mask;
    }
    ctx.putImageData(garment, 0, 208);
    image = canvas.toDataURL();
    strokes = [
      stroke(1, 0.033, [
        [330, 262],
        [341, 279],
        [350, 300],
        [359, 326],
        [363, 350],
      ]),
    ];
  }
  if (id === "astronaut-colorful-clutter-synthetic") {
    const photo = new Image();
    photo.src = image;
    await photo.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(photo, 0, 0);
    // Three colored shelves and fine deterministic surface pattern. Paint only
    // where this public image contains backdrop; the subject pixels are untouched.
    const pattern = ctx.createImageData(105, 165);
    const tones = [
      [
        [47, 101, 154],
        [65, 117, 154],
        [103, 128, 150],
      ],
      [
        [127, 69, 86],
        [153, 86, 86],
        [151, 110, 87],
      ],
      [
        [59, 111, 86],
        [87, 120, 78],
        [116, 124, 77],
      ],
    ];
    for (let y = 0; y < pattern.height; y++) {
      for (let x = 0; x < pattern.width; x++) {
        const shelf = Math.floor(y / 55);
        const group = Math.floor(x / 35);
        const base = tones[shelf][group];
        const check = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? 21 : -21;
        const line = y % 55 >= 51 ? -20 : 0;
        const offset = (y * pattern.width + x) * 4;
        pattern.data.set(
          [
            base[0] + check + line,
            base[1] - check / 2 + line,
            base[2] + check / 3 + line,
            255,
          ],
          offset,
        );
      }
    }
    ctx.putImageData(pattern, 35, 30);
    image = canvas.toDataURL();
    strokes = [
      stroke(-1, 0.09, [
        [87, 45],
        [87, 95],
        [87, 145],
        [87, 183],
      ]),
    ];
  }
  if (id === "astronaut-full")
    strokes = [
      stroke(-1, 0.082, [
        [31, 30],
        [38, 79],
        [48, 134],
        [58, 188],
        [53, 231],
      ]),
    ];
  if (id === "astronaut-wall")
    strokes = [
      stroke(-1, 0.075, [
        [99, 24],
        [105, 62],
        [112, 100],
        [109, 126],
      ]),
    ];
  if (id === "coffee-wood")
    strokes = [
      {
        value: -1,
        radius: 0.085,
        points: [
          [525, 50],
          [519, 110],
          [510, 175],
          [512, 220],
          [516, 270],
          [521, 330],
        ].map(([x, y]) => ({ x: x / 600, y: y / 400 })),
      },
    ];
  if (id === "situation-room")
    strokes = [
      {
        value: 1,
        radius: 0.025,
        points: [
          [604, 114],
          [641, 117],
        ].map(([x, y]) => ({
          x: (x - 390) / 300,
          y: (y - 45) / 335,
        })),
      },
    ];
  if (id === "cat")
    strokes = [
      stroke(-1, 0.105, [
        [405, 55],
        [431, 92],
        [462, 135],
        [478, 190],
      ]),
    ];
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
  if (
    id !== "sideways-pair" &&
    !syntheticGlasses &&
    !id.endsWith("-synthetic")
  ) {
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
  window.researchFixture = { project, input, strokes: strokes || [] };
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

function startProof({
  proof,
  budget,
  proofPage,
  showPreserveStroke,
  maskLayout,
  subjectAwareDither,
}) {
  const { project, input, strokes } = window.researchFixture;
  Object.assign(project.settings, proofPage, { colors: budget });
  if (maskLayout)
    Object.assign(project.settings, {
      dotLayout: maskLayout,
      stagger: false,
      diameter: 2.6,
      ...(subjectAwareDither ? { backgroundDotReduction: 35 } : {}),
    });
  const main = document.querySelector("main");
  main.className = maskLayout ? "mask-proof" : "";
  if (subjectAwareDither) main.classList.add("subject-aware-proof");
  window.maskProofControl = undefined;
  main.replaceChildren(
    Object.assign(document.createElement("h1"), { textContent: proof }),
  );
  const context = document.createElement("div");
  context.className = "row context";
  window.panel(
    context,
    "Accepted crop",
    input.data,
    input.inputWidth,
    input.inputHeight,
  );
  if (!maskLayout && (project.id === "coffee-wood" || showPreserveStroke)) {
    const { inputWidth: w, inputHeight: h, rect, data } = input;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.putImageData(new ImageData(data, w, h), 0, 0);
    for (const stroke of strokes) {
      const points = stroke.points.map(({ x, y }) => [
        ((x - rect.x) / rect.width) * w,
        ((y - rect.y) / rect.height) * h,
      ]);
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const point of points.slice(1)) ctx.lineTo(...point);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth =
        2 * stroke.radius * Math.min(w / rect.width, h / rect.height);
      ctx.strokeStyle = showPreserveStroke
        ? "rgba(255, 195, 45, 0.43)"
        : "rgba(0, 183, 208, 0.42)";
      ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = showPreserveStroke ? "#684300" : "#064758";
      ctx.stroke();
    }
    window.panel(
      context,
      showPreserveStroke
        ? "Preserve stroke footprint"
        : "Simplify stroke footprint",
      canvas,
    );
  }
  main.append(context);
  const caption = document.createElement("p");
  caption.textContent = `${proofPage.width} × ${proofPage.height} in · 60 columns · 2–${project.settings.diameter} mm dots · enabled Maui chart-estimate palette`;
  if (subjectAwareDither)
    caption.textContent += " · 35% Background dot reduction";
  main.append(caption);
  const rows = document.createElement("div");
  rows.className = "arms";
  main.append(rows);
}

async function runArm({
  moduleRoot,
  arm,
  brush,
  perFace,
  exportPrint,
  includeFields,
  maskLayout,
  subjectAwareDither,
}) {
  const { project, input, strokes: fixtureStrokes } = window.researchFixture;
  if (brush && !fixtureStrokes.length)
    throw Error(`No brush stroke defined for ${project.id}`);
  const strokes = brush ? fixtureStrokes : [];
  const { featurePrepare, subjectDitherForeground } = await import(
    `${moduleRoot}/features.ts`
  );
  const { dotMarks } = await import(`${moduleRoot}/dots.ts`);
  const { geometry } = await import(`${moduleRoot}/processing.ts`);
  const { validateProject } = await import(`${moduleRoot}/storage.ts`);
  const { rgb } = await import(`${moduleRoot}/color.ts`);
  const { width, height, inputWidth: w, inputHeight: h, rect, data } = input;
  const { analysis, palette } = project;
  const activeMask = !!maskLayout && arm !== "baseline";
  const regular = maskLayout === "regular";
  const settings = activeMask
    ? {
        ...project.settings,
        shapeMask: {
          ...(await import(`${moduleRoot}/shape-mask.ts`)).shapeMaskDefaults,
          mode: arm === "subject-aware-dither" ? "dither" : arm,
          ...(arm === "subject-aware-dither" ? { subjectAwareV1: 1 } : {}),
          ...(regular ? {} : { adaptive: 1 }),
        },
      }
    : project.settings;
  const faceAxis = project.id === "sideways-pair" ? "y" : "x";
  const orderedFaces = [...analysis.faces].sort(
    (a, b) => a.box[faceAxis] - b.box[faceAxis],
  );
  const controlTarget =
    project.id === "situation-room" && perFace && arm !== "baseline"
      ? {
          x: arm === "glasses-original" ? (630 - 390) / 300 : (435 - 390) / 300,
          y: arm === "glasses-original" ? (120 - 45) / 335 : (325 - 45) / 335,
        }
      : undefined;
  const targetFaces = controlTarget
    ? orderedFaces.filter(
        ({ box }) =>
          controlTarget.x >= box.x &&
          controlTarget.x <= box.x + box.width &&
          controlTarget.y >= box.y &&
          controlTarget.y <= box.y + box.height,
      )
    : [];
  if (controlTarget && targetFaces.length !== 1)
    throw Error(
      `${arm}: expected one measured face at the target, found ${targetFaces.length}`,
    );
  const originalFaceAnchors = controlTarget
    ? [targetFaces[0].box]
    : perFace && arm !== "baseline"
      ? [
          orderedFaces[
            arm === "upper-original" || arm === "left-original"
              ? 0
              : orderedFaces.length - 1
          ].box,
        ]
      : undefined;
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
    strokes,
    rect,
    originalFaceAnchors,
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
      strokes,
      originalFaceAnchors,
    });
  });
  const workerMs = performance.now() - start;
  const detailed = !!art.dotField;
  const field = art.dotField ?? art;
  const g = geometry(settings, art.width, art.height);
  const packStart = performance.now();
  const placements = dotMarks(art, settings, g);
  const marks = regular
    ? placements.flatMap((mark) => {
        const color = mark.color ?? art.assignments[mark.cell];
        return color < 0 ? [] : [{ ...mark, color }];
      })
    : placements;
  const packingMs = performance.now() - packStart;
  const conversion = 72 / 25.4;
  const pageWidth = art.width * g.pitch;
  const pageHeight = art.height * g.pitch;
  ensure(
    art.width === width &&
      art.height === height &&
      (!detailed || (field.width === w && field.height === h)),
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
  const foreground =
    arm === "subject-aware-dither"
      ? subjectDitherForeground(
          data,
          w,
          h,
          width,
          settings,
          analysis,
          strokes,
          rect,
        )
      : undefined;
  if (activeMask) {
    const { shapeMask } = await import(`${moduleRoot}/shape-mask.ts`);
    const mask = shapeMask(
      data,
      w,
      h,
      width,
      height,
      settings.shapeMask,
      foreground
        ? {
            foreground,
            backgroundDotReduction: settings.backgroundDotReduction,
          }
        : undefined,
    );
    ensure(
      art.shapeMaskVersion === 1 &&
        art.assignments.every(
          (color, cell) => Number(color >= 0) === mask[cell],
        ),
      "worker assignments differ from the target mask",
    );
    if (regular)
      ensure(
        marks.length === art.assignments.filter((color) => color >= 0).length,
        "regular mask differs from one visible mark per assigned cell",
      );
    else
      ensure(
        field.shapeMaskV1?.length === w * h &&
          field.assignments.every(
            (color, cell) => Number(color >= 0) === field.shapeMaskV1[cell],
          ),
        "adaptive field disagrees with the mask",
      );
  }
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
        mark.color ===
          (regular
            ? art.assignments[mark.cell]
            : field.assignments[Math.floor(v) * w + Math.floor(u)]),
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
    if (!regular && !activeMask) {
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
  const backup = JSON.parse(
    JSON.stringify({
      ...project,
      settings,
      importanceStrokes: strokes,
      originalFaceAnchors,
      art,
    }),
  );
  ensure(validateProject(backup), "backup validation failed");
  ensure(
    backup.image === project.image &&
      backup.originalFile?.data === project.originalFile?.data,
    "backup changed source bytes",
  );
  ensure(
    JSON.stringify(dotMarks(backup.art, backup.settings, g)) ===
      JSON.stringify(placements),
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
  const tonePreview = foreground
    ? Uint8ClampedArray.from(data, (_, i) =>
        i % 4 === 3 ? 255 : foreground[Math.floor(i / 4)] * 255,
      )
    : activeMask
      ? data
      : prepared.detailData;
  window.panel(
    row,
    foreground
      ? "Foreground estimate (white = protected)"
      : activeMask
        ? "Mask input"
        : "Prepared tones",
    tonePreview,
    w,
    h,
  );
  window.panel(
    row,
    "60-column assignments",
    rgba(art.assignments),
    width,
    height,
  );
  if (!subjectAwareDither || detailed)
    window.panel(
      row,
      detailed ? "Detailed assignments" : "Mask paper and ink",
      filled,
      field.width,
      field.height,
    );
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
        const fieldCell = detailed
          ? cell
          : Math.floor((y * height) / h) * width + Math.floor((x * width) / w);
        if (field.assignments[fieldCell] < 0) paper++;
        preparedShift += Math.abs(
          luma(data, offset) -
            luma(subjectAwareDither ? data : prepared.detailData, offset),
        );
        assignmentShift += Math.abs(
          luma(activeMask ? data : prepared.detailData, offset) -
            luma(filled, fieldCell * 4),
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
  let regions;
  if (subjectAwareDither) {
    // Crop-relative sample rectangles chosen from the source before comparing arms.
    const sourceRegions =
      project.id === "situation-room"
        ? { "left wall": [0.02, 0.1, 0.27, 0.56] }
        : project.id === "quest-pale-suit"
          ? {
              "left suit fabric": [0.055, 0.415, 0.255, 0.86],
              "right suit fabric": [0.83, 0.56, 0.98, 0.84],
              "lower airlock panel": [0.43, 0.69, 0.61, 0.82],
              "overhead equipment": [0.04, 0.03, 0.92, 0.22],
            }
          : {};
    const inksByCell = art.assignments.map((color) =>
      color < 0 ? null : art.palette[color].id,
    );
    if (arm === "dither") window.maskProofControl = { inksByCell, art, marks };
    const control = window.maskProofControl;
    if (!foreground && arm === "subject-aware-dither")
      ensure(
        JSON.stringify([art, marks]) ===
          JSON.stringify([control.art, control.marks]),
        "fallback artwork changed",
      );
    regions = Object.fromEntries(
      Object.entries({
        "whole crop": [0, 0, 1, 1],
        ...Object.fromEntries(
          analysis.faces.map(({ box }, index) => [
            `face ${index + 1}`,
            [
              (box.x - rect.x) / rect.width,
              (box.y - rect.y) / rect.height,
              (box.x + box.width - rect.x) / rect.width,
              (box.y + box.height - rect.y) / rect.height,
            ],
          ]),
        ),
        ...sourceRegions,
      }).map(([label, bounds]) => {
        const [left, top, right, bottom] = bounds;
        const includes = (x, y) =>
          x >= left && x < right && y >= top && y < bottom;
        let removedCells = 0;
        let addedCells = 0;
        let changedInks = 0;
        for (const [cell, ink] of inksByCell.entries()) {
          const x = ((cell % width) + 0.5) / width;
          const y = (Math.floor(cell / width) + 0.5) / height;
          if (!includes(x, y)) continue;
          if (control.inksByCell[cell] !== null && ink === null) removedCells++;
          if (control.inksByCell[cell] === null && ink !== null) addedCells++;
          if (
            control.inksByCell[cell] !== null &&
            ink !== null &&
            control.inksByCell[cell] !== ink
          )
            changedInks++;
        }
        return [
          label,
          {
            bounds,
            marks: marks.filter((m) =>
              includes((m.x - g.left) / pageWidth, (m.y - g.top) / pageHeight),
            ).length,
            ...(arm === "subject-aware-dither"
              ? { removedCells, addedCells, changedInks }
              : {}),
          },
        ];
      }),
    );
  }
  const pdf = exportPrint
    ? Array.from(
        await (
          await import(`${moduleRoot}/export.ts`)
        ).artworkPDF([
          {
            ...project,
            settings,
            title: `${project.id} - ${arm}`,
            importanceStrokes: strokes,
            originalFaceAnchors,
            art,
          },
        ]),
      )
    : undefined;
  return {
    pdf,
    measurements: {
      strokes,
      originalFaceAnchors,
      ...(maskLayout ? { shapeMask: settings.shapeMask } : {}),
      ...(subjectAwareDither
        ? {
            backgroundDotReduction: settings.backgroundDotReduction,
            regions,
            ...(arm === "subject-aware-dither"
              ? {
                  foregroundEstimated: !!foreground,
                  backgroundPixels: foreground?.filter((value) => value < 0.5)
                    .length,
                }
              : {}),
          }
        : {}),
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
          prepared: Array.from(
            activeMask && subjectAwareDither ? data : prepared.detailData,
          ),
          ...(foreground ? { subjectForeground: Array.from(foreground) } : {}),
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
.dots-only.mask-proof { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px 16px; align-items: start; }
.subject-aware-proof:not(.dots-only) .context { display: none; }
.subject-aware-proof .arm { grid-template-columns: repeat(3, 1fr); }
.dots-only.mask-proof.subject-aware-proof { grid-template-columns: repeat(3, 1fr); }
.dots-only.mask-proof h1, .dots-only.mask-proof > p { grid-column: 1 / -1; margin: 0; }
.dots-only.mask-proof > p { grid-row: 2; }
.dots-only.mask-proof .context, .dots-only.mask-proof .arm { display: block; grid-row: 3; border: 0; padding: 0; }
.dots-only.mask-proof .context { padding-top: 28px; }
.dots-only.mask-proof .arms { display: contents; }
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
