import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const [input, output] = process.argv.slice(2);
assert(
  input && output,
  "Pass the close-crop proof directory and an output directory.",
);
const fields = JSON.parse(
  await readFile(join(input, "situation-room-12-threshold.json"), "utf8"),
);
const sourceSummary = JSON.parse(
  await readFile(join(input, "summary.json"), "utf8"),
);
await mkdir(output, { recursive: true });
const origin = "http://127.0.0.1:5173";
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1260, height: 900 },
  });
  await page
    .context()
    .route(/^http/, (route) =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort(),
    );
  await page.route(origin + "/rim-sampling", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><meta charset="utf-8"><title>Rim color sampling</title>
        <style>*{box-sizing:border-box}body{margin:0;background:#eef0ed;color:#253530;font:14px system-ui}
        main{padding:16px;display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
        header{grid-column:1/-1}h1,h2,p{margin:0 0 5px}h1{font-size:20px}h2{font-size:16px}
        figure{margin:0}canvas,svg{display:block;width:100%;height:auto;background:white}
        canvas{image-rendering:pixelated}</style><main></main>`,
    }),
  );
  await page.goto(origin + "/rim-sampling");
  const report = await page.evaluate(run, {
    fields,
    caseSummary: sourceSummary.cases.find(
      ({ id, budget }) => id === "situation-room" && budget === 12,
    ),
  });
  await page
    .locator("main")
    .screenshot({ path: join(output, "shape-mask-rim-sampling.png") });
  await writeFile(
    join(output, "shape-mask-rim-sampling.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report.counts));
} finally {
  await browser.close();
}

async function run({ fields, caseSummary }) {
  const { lab, rgb, distance } = await import("/src/color.ts");
  const { averageMaskColors } = await import("/src/shape-mask.ts");
  const { processPixels, selectPalette, geometry } =
    await import("/src/processing.ts");
  const { dotMarks } = await import("/src/dots.ts");
  const { artworkSVG } = await import("/src/render.ts");
  const { default: physicalPalette } =
    await import("/src/palettes.json?import");
  const {
    width: tw,
    height: th,
    inputWidth: w,
    inputHeight: h,
    art,
    rect,
  } = fields;
  const data = Uint8ClampedArray.from(fields.source);
  const settings = { ...fields.settings, dotLayout: "regular", stagger: false };
  const current = art.assignments;
  const occupancy = Uint8Array.from(current, (index) => Number(index >= 0));
  const mask = settings.shapeMask;
  if (
    w !== 4 * tw ||
    h !== 4 * th ||
    mask.local !== 0 ||
    mask.mode !== "threshold" ||
    settings.priority !== "Subject Silhouette"
  ) {
    throw Error(
      "Expected the recorded 4× close Threshold proof with neutral-aware matching.",
    );
  }
  const rgbPixels = Array.from({ length: w * h }, (_, i) =>
    [0, 1, 2].map(
      (k) => 255 + ((data[i * 4 + k] - 255) * data[i * 4 + 3]) / 255,
    ),
  );
  const wholeMean = averageMaskColors(data, w, h, tw, th);
  const clusterMean = wholeMean.slice();
  const darkest = wholeMean.slice();
  const edgeFlags = new Uint8Array(tw * th);
  const edgeCounts = new Uint8Array(tw * th);
  const edgeGradientCutoff = 18;
  const minimumSupportingSamples = 2;
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const gradient = (x, y) => {
    if (x === 0 || x === w - 1 || y === 0 || y === h - 1) return 0;
    const i = y * w + x;
    return Math.max(
      ...[0, 1, 2].flatMap((k) => [
        Math.abs(rgbPixels[i + 1][k] - rgbPixels[i - 1][k]),
        Math.abs(rgbPixels[i + w][k] - rgbPixels[i - w][k]),
      ]),
    );
  };
  const orderByCenter = (a, b) => a.radius - b.radius || a.index - b.index;
  const indexes = [...occupancy.keys()].filter((i) => occupancy[i]);
  for (const cell of occupancy.keys()) {
    const left = (cell % tw) * 4;
    const top = Math.floor(cell / tw) * 4;
    const samples = Array.from({ length: 16 }, (_, index) => {
      const dx = index % 4,
        dy = Math.floor(index / 4);
      const x = left + dx,
        y = top + dy,
        value = rgbPixels[y * w + x];
      const rawInk = 1 - Math.min(...value) / 255;
      const ink = rawInk ? clamp((rawInk - 0.5) * mask.contrast + 0.5) : 0;
      return {
        index,
        value,
        lab: lab(value),
        radius: Math.hypot(dx - 1.5, dy - 1.5),
        edge: ink >= mask.threshold && gradient(x, y) >= edgeGradientCutoff,
      };
    });
    edgeCounts[cell] = samples.filter((sample) => sample.edge).length;
    edgeFlags[cell] = Number(edgeCounts[cell] >= minimumSupportingSamples);
    if (!occupancy[cell]) continue;
    const least = [...samples].sort(
      (a, b) => a.lab[0] - b.lab[0] || orderByCenter(a, b),
    )[0];
    if (edgeFlags[cell]) darkest.set(least.value, cell * 3);

    let seeds = [samples[0].lab, samples[0].lab];
    let separation = 0;
    for (const a of samples)
      for (const b of samples.slice(a.index + 1)) {
        const d = distance(a.lab, b.lab);
        if (d > separation) {
          separation = d;
          seeds = [a.lab, b.lab];
        }
      }
    if (!separation) continue;
    const mean = (members, key) =>
      [0, 1, 2].map(
        (k) =>
          members.reduce((sum, sample) => sum + sample[key][k], 0) /
          members.length,
      );
    let members;
    let previous = "";
    for (let iteration = 0; iteration < 40; iteration++) {
      const membership = samples.map((sample) =>
        Number(distance(sample.lab, seeds[1]) < distance(sample.lab, seeds[0])),
      );
      members = [0, 1].map((cluster) =>
        samples.filter((_, i) => membership[i] === cluster),
      );
      if (
        membership.join("") === previous ||
        members.some((group) => group.length === 0)
      )
        break;
      previous = membership.join("");
      seeds = members.map((group) => mean(group, "lab"));
    }
    members.sort(
      (a, b) =>
        b.length - a.length ||
        orderByCenter(
          [...a].sort(orderByCenter)[0],
          [...b].sort(orderByCenter)[0],
        ),
    );
    clusterMean.set(mean(members[0], "value"), cell * 3);
  }
  const frozenPalette = art.palette;
  const variants = {
    mean: { label: "Whole-cell RGB mean", samples: wholeMean },
    majority: { label: "Two Lab clusters · majority", samples: clusterMean },
    darkest: { label: "Darkest sample in flagged cells", samples: darkest },
  };
  const paletteDescription = (marker) =>
    marker && {
      id: marker.id,
      code: marker.code,
      hex: marker.hex,
      lightness: lab(rgb(marker.hex))[0],
    };
  const lockedSettings = { ...settings, colors: frozenPalette.length };
  const apply = (samples, allowed = frozenPalette, query = lockedSettings) =>
    processPixels(data, tw, th, query, allowed, undefined, {
      occupancy,
      colors: samples,
    });
  const markerAt = (matched, cell) =>
    matched.palette[matched.assignments[cell]];
  const inkAt = (matched, cell) => markerAt(matched, cell)?.id ?? null;
  const getLab = (samples, cell) =>
    lab(Array.from(samples.subarray(cell * 3, cell * 3 + 3)));
  const actualGeometry = geometry(settings, tw, th);
  let fixedMarks;
  for (const arm of Object.values(variants)) {
    arm.matched = apply(arm.samples);
    const marks = dotMarks(arm.matched, settings, actualGeometry);
    const signature = JSON.stringify(
      marks.map(({ id, x, y, diameter, font, footprint }) => [
        id,
        x,
        y,
        diameter,
        font,
        footprint,
      ]),
    );
    if (fixedMarks && fixedMarks !== signature)
      throw Error("A sampling arm moved a mark.");
    fixedMarks = signature;
    if (marks.length !== indexes.length)
      throw Error("Regular marks must match occupied cells.");
  }
  if (
    !current.every(
      (index, cell) =>
        (art.palette[index]?.id ?? null) === inkAt(variants.mean.matched, cell),
    )
  )
    throw Error(
      "Exact production replay did not match the frozen mean assignments.",
    );

  const rimPoints = [
    ["A", "Faint left temple", 69, 86],
    ["B", "Near left temple", 76, 87],
    ["C", "Bridge", 104, 87],
    ["D", "Upper rim", 116, 86],
    ["E", "Upper rim", 122, 86],
    ["F", "Outer rim", 144, 94],
  ];
  const named = rimPoints.map(([label, feature, x, y]) => ({
    label,
    feature,
    source: [x, y],
    cell: Math.floor(y / 4) * tw + Math.floor(x / 4),
  }));
  const compareArms = (cell, rim) =>
    Object.fromEntries(
      Object.entries(variants).map(([name, { samples, matched }]) => {
        const sampledLab = getLab(samples, cell);
        const ink = paletteDescription(markerAt(matched, cell));
        const rimInk = paletteDescription(markerAt(matched, rim));
        const rawLabInk = occupancy[cell]
          ? frozenPalette.reduce((best, marker) =>
              distance(sampledLab, lab(rgb(marker.hex))) <
              distance(sampledLab, lab(rgb(best.hex)))
                ? marker
                : best,
            )
          : undefined;
        return [
          name,
          {
            sampledRgb: Array.from(samples.subarray(cell * 3, cell * 3 + 3)),
            sampledLightness: sampledLab[0],
            marker: ink ?? null,
            rawLabMarker: paletteDescription(rawLabInk) ?? null,
            sourceLightnessMinusRim: sampledLab[0] - getLab(samples, rim)[0],
            markerLightnessMinusRim:
              ink && rimInk ? ink.lightness - rimInk.lightness : null,
          },
        ];
      }),
    );
  const table = named.map(({ label, feature, source, cell }) => {
    const col = cell % tw,
      row = Math.floor(cell / tw);
    const neighbors = [];
    for (const dy of [-1, 0, 1])
      for (const dx of [-1, 0, 1]) {
        if (dx === 0 && dy === 0) continue;
        const next = (row + dy) * tw + col + dx;
        neighbors.push({
          offset: [dx, dy],
          cell: [col + dx, row + dy],
          occupied: !!occupancy[next],
          edgeFlag: !!edgeFlags[next],
          arms: compareArms(next, cell),
        });
      }
    return {
      label,
      feature,
      source,
      cell: [col, row],
      occupied: !!occupancy[cell],
      edgeFlag: !!edgeFlags[cell],
      supportingEdgeSamples: edgeCounts[cell],
      arms: compareArms(cell, cell),
      neighbors,
    };
  });

  // Follow the photographed reflection from the bridge toward the outer end;
  // the lower rim is not resolved well enough to trace a complete lens.
  const trace = [
    // rim column/row, adjoining eye or shadow, neighboring skin.
    [26, 21, 27, 22, 26, 19],
    [27, 21, 28, 22, 27, 19],
    [28, 21, 28, 22, 28, 19],
    [29, 21, 29, 22, 29, 19],
    [30, 21, 30, 22, 30, 19],
    [31, 21, 31, 22, 31, 19],
    [32, 21, 32, 22, 32, 19],
    [33, 21, 33, 22, 33, 19],
    [34, 22, 34, 23, 34, 20],
    [35, 22, 35, 23, 36, 20],
    [36, 23, 35, 23, 37, 22],
    [37, 23, 36, 24, 38, 22],
    [37, 24, 36, 24, 38, 24],
  ].map(([rx, ry, ex, ey, sx, sy]) => ({
    rim: ry * tw + rx,
    eye: ey * tw + ex,
    skin: sy * tw + sx,
  }));
  const xy = (cell) => [cell % tw, Math.floor(cell / tw)];
  const traceTable = trace.map(({ rim, eye, skin }) => ({
    rim: xy(rim),
    eye: xy(eye),
    skin: xy(skin),
    occupied: [rim, eye, skin].map((cell) => !!occupancy[cell]),
    arms: Object.fromEntries(
      Object.entries(variants).map(([name, { samples, matched }]) => {
        const inks = [rim, eye, skin].map(
          (cell) => paletteDescription(markerAt(matched, cell)) ?? null,
        );
        const l = [rim, eye, skin].map((cell) => getLab(samples, cell)[0]);
        return [
          name,
          {
            rimMarker: inks[0],
            eyeMarker: inks[1],
            skinMarker: inks[2],
            rimMinusEyeSourceLightness: l[0] - l[1],
            rimMinusSkinSourceLightness: l[0] - l[2],
            rimMinusEyeMarkerLightness:
              inks[0] && inks[1] ? inks[0].lightness - inks[1].lightness : null,
            rimMinusSkinMarkerLightness:
              inks[0] && inks[2] ? inks[0].lightness - inks[2].lightness : null,
          },
        ];
      }),
    ),
  }));
  const occupiedTrace = trace.filter(({ rim }) => occupancy[rim]);
  const counted = named.filter(({ cell }) => occupancy[cell]);
  const counts = Object.fromEntries(
    Object.entries(variants).map(([name, { matched, samples }]) => [
      name,
      {
        changedMainRimCells: counted.filter(
          ({ cell }) =>
            inkAt(matched, cell) !== inkAt(variants.mean.matched, cell),
        ).length,
        changedTracedRimCells: occupiedTrace.filter(
          ({ rim }) =>
            inkAt(matched, rim) !== inkAt(variants.mean.matched, rim),
        ).length,
        changedOccupiedPageCells: indexes.filter(
          (cell) => inkAt(matched, cell) !== inkAt(variants.mean.matched, cell),
        ).length,
        rawLabDisagreementsPage: indexes.filter((cell) => {
          const sample = getLab(samples, cell);
          const best = frozenPalette.reduce((winner, marker) =>
            distance(sample, lab(rgb(marker.hex))) <
            distance(sample, lab(rgb(winner.hex)))
              ? marker
              : winner,
          );
          return best.id !== inkAt(matched, cell);
        }).length,
      },
    ]),
  );

  // Reproduce the production metric only for the exploratory weighted palette selection.
  // All locked-palette matches above go through the production processPixels path itself.
  const neutralError = (source, ink) =>
    distance(source, ink) +
    2 *
      Math.max(0, 1 - (source[1] ** 2 + source[2] ** 2) / 144) *
      ((source[1] - ink[1]) ** 2 + (source[2] - ink[2]) ** 2);
  const stride = Math.max(1, Math.ceil(indexes.length / 1800));
  const sampleCells = indexes.filter((_, i) => i % stride === 0);
  const eligible = physicalPalette.markers.filter((marker) => marker.enabled);
  const baselineSelection = selectPalette(
    sampleCells.map((cell) => getLab(wholeMean, cell)),
    eligible,
    settings.colors,
    undefined,
    neutralError,
  );
  if (
    baselineSelection.map(({ id }) => id).join() !==
    frozenPalette.map(({ id }) => id).join()
  )
    throw Error("Exploratory metric failed to replay the original palette.");
  const rimCells = new Set(occupiedTrace.map(({ rim }) => rim));
  const weightedCells = [...new Set([...sampleCells, ...rimCells])];
  const weightedPalette = selectPalette(
    weightedCells.map((cell) => getLab(wholeMean, cell)),
    eligible,
    settings.colors,
    weightedCells.map((cell) => (rimCells.has(cell) ? 8 : 1)),
    neutralError,
  );
  const weightedMatch = apply(wholeMean, weightedPalette, {
    ...settings,
    colors: weightedPalette.length,
  });
  const pairs = occupiedTrace
    .flatMap(({ rim, eye, skin }) => [
      [rim, eye],
      [rim, skin],
    ])
    .filter(([, neighbor]) => occupancy[neighbor]);
  const successes = (matched) =>
    pairs.filter(
      ([rim, neighbor]) => inkAt(matched, rim) !== inkAt(matched, neighbor),
    ).length;
  const baselineSeparated = successes(variants.mean.matched);
  const rejected = eligible.filter(
    (marker) => !frozenPalette.some(({ id }) => id === marker.id),
  );
  const keyCells = [...new Set(pairs.flat())];
  if (frozenPalette.length + 1 > settings.colors)
    throw Error("The additive test needs one unused palette slot.");
  const polarity = (samples, art, field) => {
    const result = {
      agrees: 0,
      reversed: 0,
      sameInkLightness: 0,
      sameSourceLightness: 0,
    };
    for (const row of occupiedTrace) {
      const { rim } = row;
      const neighbor = row[field];
      if (!occupancy[neighbor]) continue;
      const sourceSign = Math.sign(
        getLab(samples, rim)[0] - getLab(samples, neighbor)[0],
      );
      const markerSign = Math.sign(
        lab(rgb(markerAt(art, rim).hex))[0] -
          lab(rgb(markerAt(art, neighbor).hex))[0],
      );
      if (sourceSign === 0) result.sameSourceLightness++;
      else if (markerSign === 0) result.sameInkLightness++;
      else if (sourceSign === markerSign) result.agrees++;
      else result.reversed++;
    }
    return result;
  };

  function additionalInk(samples, matched) {
    const source = new Map(
      keyCells.map((cell) => [cell, getLab(samples, cell)]),
    );
    const original = new Map(
      keyCells.map((cell) => [cell, markerAt(matched, cell)]),
    );
    let best;
    let additionsThatChangeReferenceCells = 0;
    let additionsThatSeparateACollision = 0;
    for (const marker of rejected) {
      const markerLab = lab(rgb(marker.hex));
      const deltas = keyCells.map(
        (cell) =>
          neutralError(source.get(cell), markerLab) -
          neutralError(source.get(cell), lab(rgb(original.get(cell).hex))),
      );
      const proposed = (cell) =>
        deltas[keyCells.indexOf(cell)] < 0 ? marker : original.get(cell);
      const affected = deltas.filter((delta) => delta < 0).length;
      if (affected) additionsThatChangeReferenceCells++;
      const recovered = pairs.filter(
        ([rim, neighbor]) =>
          original.get(rim).id === original.get(neighbor).id &&
          proposed(rim).id !== proposed(neighbor).id,
      ).length;
      if (recovered) additionsThatSeparateACollision++;
      const score = {
        ink: paletteDescription(marker),
        recovered,
        separatedPairs: pairs.filter(
          ([rim, neighbor]) => proposed(rim).id !== proposed(neighbor).id,
        ).length,
        nearestCostMargin: Math.min(...deltas),
        changedReferenceCells: affected,
      };
      if (
        !best ||
        score.recovered > best.recovered ||
        (score.recovered === best.recovered &&
          score.separatedPairs > best.separatedPairs) ||
        (score.recovered === best.recovered &&
          score.separatedPairs === best.separatedPairs &&
          score.nearestCostMargin < best.nearestCostMargin)
      )
        best = score;
    }
    const allowed = [
      ...frozenPalette,
      eligible.find(({ id }) => id === best.ink.id),
    ];
    const tested = apply(samples, allowed, {
      ...settings,
      colors: allowed.length,
    });
    if (best.separatedPairs !== successes(tested))
      throw Error("Additive test failed exact matching replay.");
    return {
      additionsTested: rejected.length,
      additionsThatChangeReferenceCells,
      additionsThatSeparateACollision,
      hypothetical: {
        ...best,
        budget: settings.colors,
        candidatePaletteSize: allowed.length,
        changedOccupiedCells: indexes.filter(
          (cell) => inkAt(tested, cell) !== inkAt(matched, cell),
        ).length,
        lightnessPolarity: {
          eye: polarity(samples, tested, "eye"),
          skin: polarity(samples, tested, "skin"),
        },
      },
    };
  }
  const main = document.querySelector("main");
  const header = document.createElement("header");
  header.innerHTML = `<h1>Thin eyewear · color sampling only</h1><p>8 × 10 in · 60 columns · fixed regular centers, mask and ${frozenPalette.length} inks (budget 12)</p>`;
  main.append(header);
  const addPanel = (name, element) => {
    const panel = document.createElement("figure");
    panel.append(
      Object.assign(document.createElement("h2"), { textContent: name }),
      element,
    );
    main.append(panel);
  };
  const [left, top, right, bottom] = [55, 67, 165, 111];
  const canvas = document.createElement("canvas");
  canvas.width = (right - left) * 4;
  canvas.height = (bottom - top) * 4;
  const raw = document.createElement("canvas");
  raw.width = w;
  raw.height = h;
  raw.getContext("2d").putImageData(new ImageData(data, w, h), 0, 0);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    raw,
    left,
    top,
    right - left,
    bottom - top,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  ctx.strokeStyle = "#ffd078";
  for (const { rim } of trace) {
    const [x, y] = xy(rim);
    ctx.strokeRect((x * 4 - left) * 4, (y * 4 - top) * 4, 16, 16);
  }
  ctx.font = "12px sans-serif";
  for (const {
    label,
    source: [x, y],
  } of named) {
    const px = (x - left) * 4 + 2,
      py = (y - top) * 4 + 2;
    ctx.strokeStyle = "#00ffff";
    ctx.strokeRect(px - 3, py - 3, 6, 6);
    ctx.strokeText(label, px - 4, py - 9);
  }
  addPanel("Accepted source · diagnostic samples", canvas);
  const viewport = {
    x: actualGeometry.left + (left * actualGeometry.pitch) / 4,
    y: actualGeometry.top + (top * actualGeometry.pitch) / 4,
    width: ((right - left) * actualGeometry.pitch) / 4,
    height: ((bottom - top) * actualGeometry.pitch) / 4,
  };
  for (const { label, matched } of Object.values(variants)) {
    const host = document.createElement("div");
    host.innerHTML = artworkSVG(
      {
        title: "Situation Room",
        settings,
        art: matched,
        edits: {},
        palette: physicalPalette,
      },
      true,
      false,
      undefined,
      viewport,
    );
    addPanel(label, host);
  }

  return {
    fixture: "situation-room",
    sourceHashes: caseSummary.detection.sourceSha256,
    rect,
    settings,
    grid: [tw, th],
    sourceSize: [w, h],
    detailCrop: [left, top, right, bottom],
    productionMetric: "Subject Silhouette neutral-aware Lab",
    edgeFlag: {
      channelDifferenceCutoff: edgeGradientCutoff,
      minimumSupportingSamples,
      requireThresholdInk: true,
    },
    palette: frozenPalette.map(paletteDescription),
    occupiedCells: indexes.length,
    countedRimCells: counted.length,
    counts,
    table,
    trace: {
      description:
        "Manually observed upper/outer band only, not full lens circumference. Coordinates are zero-based target cells.",
      tracedCells: trace.length,
      occupiedCells: occupiedTrace.length,
      table: traceTable,
    },
    paletteCheck: {
      existingSeparatedNeighborPairs: baselineSeparated,
      totalNeighborPairs: pairs.length,
      weightedSampledRimCells: weightedCells.filter((cell) =>
        rimCells.has(cell),
      ).length,
      rimCellsAddedBeyondProductionStride:
        weightedCells.length - sampleCells.length,
      lockedArmsSeparatedNeighborPairs: Object.fromEntries(
        Object.entries(variants).map(([name, { matched }]) => [
          name,
          successes(matched),
        ]),
      ),
      weighting: "8× on sampled occupied rim cells",
      weightedPalette: weightedPalette.map(paletteDescription),
      weightedPairsSeparated: successes(weightedMatch),
      weightedChangedOccupiedCells: indexes.filter(
        (cell) =>
          inkAt(weightedMatch, cell) !== inkAt(variants.mean.matched, cell),
      ).length,
      lockedArmsLightnessPolarity: Object.fromEntries(
        Object.entries(variants).map(([name, { samples, matched }]) => [
          name,
          {
            eye: polarity(samples, matched, "eye"),
            skin: polarity(samples, matched, "skin"),
          },
        ]),
      ),
      additionalInkBySamplingArm: Object.fromEntries(
        Object.entries(variants).map(([name, { samples, matched }]) => [
          name,
          additionalInk(samples, matched),
        ]),
      ),
    },
  };
}
