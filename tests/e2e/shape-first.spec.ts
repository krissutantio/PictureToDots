import { readFile, writeFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import type { Project } from "../../src/types";
import { step, studio, shapeTools } from "./helpers";

async function turtlePhoto(page: Page) {
  const source = await readFile(
    "tests/fixtures/shape-first-turtle.svg",
    "utf8",
  );
  const png = await page.evaluate(async (svg) => {
    const canvas = document.createElement("canvas");
    canvas.width = 600;
    canvas.height = 660;
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    await image.decode();
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  }, source);
  return {
    name: "rainbow-turtle.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  };
}

async function acceptCenteredCrop(page: Page) {
  await page.getByRole("button", { name: "Center / 1×", exact: true }).click();
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
}

async function saveBackup(page: Page): Promise<Project> {
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Project saved");
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

async function importBackup(page: Page, saved: Project) {
  await page
    .locator('input[type="file"][accept=".json"]')
    .first()
    .setInputFiles({
      name: "shape-first-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
  await expect(page.getByRole("status")).toContainText("Backup imported");
  await page.getByRole("button", { name: "Colored", exact: true }).click();
}

const contours = '[data-shape-kind="outline"]';
const fills = '[data-shape-kind="fill"]';
const inks = (root: Locator, selector: string) =>
  root
    .locator(`${selector} circle`)
    .evaluateAll((circles) => [
      ...new Set(circles.map((circle) => circle.getAttribute("fill"))),
    ]);
const regionMarks = (id: string) => `${fills}[data-shape-region="${id}"]`;
const snapshot = (root: Locator, selector: string) =>
  root
    .locator(selector)
    .evaluateAll((nodes) => nodes.map((node) => node.outerHTML));

async function shapeAt(outline: Locator, x: number, y: number) {
  await outline.scrollIntoViewIfNeeded();
  return outline.evaluate(
    (element, { x, y }) => {
      const svg = element as unknown as SVGSVGElement;
      const view = svg.viewBox.baseVal;
      const point = new DOMPoint(
        view.width * x,
        view.height * y,
      ).matrixTransform(svg.getScreenCTM()!);
      const shape = document.elementFromPoint(point.x, point.y);
      return {
        id: shape?.getAttribute("data-shape-region"),
        x: point.x,
        y: point.y,
      };
    },
    { x, y },
  );
}

async function fillColor(root: Locator, id: string) {
  const circle = root.locator(regionMarks(id)).first().locator("circle");
  await expect(circle).toBeVisible();
  const hex = await circle.getAttribute("fill");
  return hex!
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => parseInt(channel, 16));
}

test("automatic turtle fills preserve independent paper and ink corrections", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await studio(page);
  const source = await turtlePhoto(page);
  await writeFile(testInfo.outputPath("turtle-source.png"), source.buffer);
  await page.locator("input[type=file]").first().setInputFiles(source);
  await acceptCenteredCrop(page);
  await step(page, 3);
  await page.getByLabel("Page size", { exact: true }).selectOption("8 × 10 in");
  await step(page, 2);
  await page.getByLabel("Grid resolution", { exact: true }).selectOption("60");
  await page.getByLabel("Maximum colors", { exact: true }).fill("12");

  await shapeTools(page);
  const launch = page.getByRole("button", {
    name: /^(Edit shape-first dots|Shape-first dots)$/,
  });
  const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
  const outline = dialog.getByRole("group", {
    name: "Paintable shape outline",
  });
  const preview = dialog.getByRole("img", {
    name: "Colored shape-first dot preview",
  });
  const generate = dialog.getByRole("button", {
    name: "Generate shape-first dots",
  });
  const adjustments = dialog.getByText("Adjust colors", { exact: true });
  const leaveBlank = dialog.getByRole("button", { name: "Leave blank" });
  const yellow = dialog.getByRole("button", {
    name: "#38 · Maui 38",
    exact: true,
  });
  const artwork = page.locator(".artwork");

  await launch.click();
  await expect(preview.locator(contours).first()).toBeVisible();
  await expect(preview.locator(fills).first()).toBeVisible();
  await expect(leaveBlank).toBeHidden();
  const automaticFills = await snapshot(preview, fills);
  const outlineMarks = await snapshot(preview, contours);
  expect(outlineMarks.length).toBeGreaterThan(30);
  expect((await inks(preview, contours)).length).toBeGreaterThan(1);
  await page.screenshot({
    path: testInfo.outputPath("turtle-automatic-preview.png"),
  });
  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(artwork.locator(contours).first()).toBeVisible();
  expect(await snapshot(artwork, fills)).toEqual(automaticFills);
  expect(await snapshot(artwork, contours)).toEqual(outlineMarks);
  await artwork.locator("svg").screenshot({
    path: testInfo.outputPath("turtle-automatic-art.png"),
  });

  await launch.click();
  await adjustments.click();
  const [head, yellowBand, adjacentBand, paper] = await Promise.all([
    shapeAt(outline, 0.81, 0.52),
    shapeAt(outline, 0.4, 0.48),
    shapeAt(outline, 0.465, 0.48),
    shapeAt(outline, 0.1, 0.1),
  ]).then((shapes) =>
    shapes.map(({ id }) => {
      expect(id).not.toBeNull();
      return id!;
    }),
  );
  expect(new Set([head, yellowBand, adjacentBand, paper]).size).toBe(4);
  const [headR, headG, headB] = await fillColor(preview, head);
  expect(headG).toBeGreaterThan(Math.max(headR, headB));
  const [shellR, shellG, shellB] = await fillColor(preview, yellowBand);
  expect(Math.min(shellR, shellG)).toBeGreaterThan(shellB + 50);
  await expect(preview.locator(regionMarks(paper))).toHaveCount(0);
  await expect(
    preview.locator(regionMarks(adjacentBand)).first(),
  ).toBeVisible();

  await leaveBlank.click();
  const adjacent = await shapeAt(outline, 0.465, 0.48);
  await page.mouse.click(adjacent.x, adjacent.y);
  await expect(preview.locator(regionMarks(adjacentBand))).toHaveCount(0);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await snapshot(artwork, fills)).toEqual(automaticFills);

  await launch.click();
  await adjustments.click();
  await expect(
    preview.locator(regionMarks(adjacentBand)).first(),
  ).toBeVisible();
  await leaveBlank.click();
  const restored = await shapeAt(outline, 0.465, 0.48);
  await page.mouse.click(restored.x, restored.y);
  await yellow.click();
  await outline.locator(`[data-shape-region="${head}"]`).press("Enter");
  await expect(
    preview.locator(regionMarks(head)).first().locator("circle"),
  ).toHaveAttribute("fill", "#faea53");
  expect(await snapshot(preview, regionMarks(yellowBand))).toEqual(
    await snapshot(artwork, regionMarks(yellowBand)),
  );
  expect(await snapshot(preview, contours)).toEqual(outlineMarks);
  expect(await snapshot(artwork, fills)).toEqual(automaticFills);
  await page.screenshot({
    path: testInfo.outputPath("turtle-adjusted-preview.png"),
  });

  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(artwork.locator(regionMarks(adjacentBand))).toHaveCount(0);
  await expect(
    artwork.locator(regionMarks(head)).first().locator("circle"),
  ).toHaveAttribute("fill", "#faea53");
  const filledMarks = await snapshot(artwork, fills);
  await page.getByRole("button", { name: "Undo edit", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(automaticFills.length);
  expect(await snapshot(artwork, fills)).toEqual(automaticFills);
  await page.getByRole("button", { name: "Redo edit", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(filledMarks.length);
  expect(await snapshot(artwork, fills)).toEqual(filledMarks);

  await page.getByRole("button", { name: "Template", exact: true }).click();
  await expect(artwork.locator(contours).first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download blank template PDF", exact: true })
    .click();
  const file = await download;
  await file.saveAs(testInfo.outputPath("turtle-symbols.pdf"));
  const pdf = await PDFDocument.load(await readFile((await file.path())!));
  expect(pdf.getPages().map((paper) => paper.getSize())).toEqual([
    { width: 576, height: 720 },
  ]);

  const saved = await saveBackup(page);
  expect(saved.originalFile?.data.split(",")[1]).toBe(
    source.buffer.toString("base64"),
  );
  expect(saved.settings.shapeDots).toBe(true);
  expect(saved.art?.shapeDots?.version).toBe(2);
  expect(saved.shapeOutline).toBeUndefined();
  expect(saved.shapeFills).toHaveProperty(head);
  expect(saved.shapeFills).toHaveProperty(yellowBand);
  expect(saved.shapeFills).not.toHaveProperty(adjacentBand);
  expect(saved.shapeFills).not.toHaveProperty(paper);
  expect(saved.art?.palette[saved.shapeFills![Number(head)]].code).toBe("38");
  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(filledMarks.length);
  expect(await snapshot(artwork, contours)).toEqual(outlineMarks);
  expect(await snapshot(artwork, fills)).toEqual(filledMarks);

  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await importBackup(page, saved);
  expect(await snapshot(artwork, contours)).toEqual(outlineMarks);
  expect(await snapshot(artwork, fills)).toEqual(filledMarks);

  const legacy = structuredClone(saved);
  const legacyShapes = legacy.art!.shapeDots!;
  legacyShapes.version = 1;
  for (const mark of legacyShapes.contours) {
    delete mark.region;
    delete mark.adjacentRegion;
    mark.color = 0;
  }
  legacy.shapeFills = {};
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await importBackup(page, legacy);
  await expect(artwork.locator(contours)).toHaveCount(outlineMarks.length);
  expect(await inks(artwork, contours)).toEqual([legacy.art!.palette[0].hex]);
  await expect(artwork.locator(fills)).toHaveCount(0);
});

for (const [photo, columns] of [
  ["chelsea", ["60"]],
  ["astronaut", ["36", "60"]],
] as const) {
  test(`${photo} can preview shape-first contours without replacing photo dots`, async ({
    page,
  }, testInfo) => {
    await page.goto("/");
    await studio(page);
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(`tests/fixtures/${photo}.png`);
    await acceptCenteredCrop(page);
    await step(page, 3);
    await page
      .getByLabel("Page size", { exact: true })
      .selectOption("8 × 10 in");
    await step(page, 2);
    await page.getByLabel("Maximum colors", { exact: true }).fill("12");
    for (const grid of columns) {
      await page
        .getByLabel("Grid resolution", { exact: true })
        .selectOption(grid);
      await shapeTools(page);
      const launch = page.getByRole("button", {
        name: "Shape-first dots",
        exact: true,
      });
      await expect(launch).toBeEnabled();
      const artwork = page.locator(".artwork svg");
      await expect(
        page.getByRole("button", {
          name: "Download blank template PDF",
          exact: true,
        }),
      ).toBeEnabled();
      const original = await artwork.innerHTML();
      await launch.click();
      const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
      const preview = dialog.getByRole("img", {
        name: "Colored shape-first dot preview",
      });
      await expect(
        dialog.getByRole("group", { name: "Paintable shape outline" }),
      ).toBeVisible();
      await expect(
        dialog.locator('[data-shape-kind="outline"]').first(),
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`${photo}-${grid}-shape-preview.png`),
      });
      await preview.locator("svg").screenshot({
        path: testInfo.outputPath(`${photo}-${grid}-source-outline-art.png`),
      });
      await dialog.getByText("Adjust colors", { exact: true }).click();
      await dialog
        .getByRole("combobox", { name: "Outline ink", exact: true })
        .selectOption("0");
      await preview.locator("svg").screenshot({
        path: testInfo.outputPath(`${photo}-${grid}-solid-outline-art.png`),
      });
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dialog).toBeHidden();
      expect(await artwork.innerHTML()).toBe(original);
    }
  });
}

test("a new mobile upload can go from crop to automatic shape dots", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await studio(page);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(await turtlePhoto(page));
  await page
    .getByRole("button", { name: "Continue to shape-first dots" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
  const generate = dialog.getByRole("button", {
    name: "Generate shape-first dots",
  });
  await expect(generate).toBeEnabled();
  await expect(dialog.locator(fills).first()).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Leave blank" }),
  ).toBeHidden();
  await page.screenshot({
    path: testInfo.outputPath("turtle-mobile-preview.png"),
  });
  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.locator('.artwork [data-shape-kind="outline"]').first(),
  ).toBeVisible();
});

test("shape painting honors the maximum ink budget", async ({ page }) => {
  await page.goto("/");
  await studio(page);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(await turtlePhoto(page));
  await acceptCenteredCrop(page);
  await step(page, 3);
  await page.getByLabel("Page size", { exact: true }).selectOption("8 × 10 in");
  await step(page, 2);
  await page.getByLabel("Grid resolution", { exact: true }).selectOption("60");
  await page.getByLabel("Maximum colors", { exact: true }).fill("2");
  await shapeTools(page);
  await page
    .getByRole("button", { name: "Shape-first dots", exact: true })
    .click();

  const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
  const outline = dialog.getByRole("group", {
    name: "Paintable shape outline",
  });
  const generate = dialog.getByRole("button", {
    name: "Generate shape-first dots",
  });
  await expect(generate).toBeEnabled();
  await expect(dialog.getByText(/^[12] of 2 inks used$/)).toBeVisible();
  await dialog.getByText("Adjust colors", { exact: true }).click();
  const outlineInk = dialog.getByRole("combobox", {
    name: "Outline ink",
    exact: true,
  });
  await expect(outlineInk).toHaveValue("");
  const sourceOutlines = await snapshot(dialog, contours);
  await dialog.getByRole("button", { name: "Clear all fills" }).click();
  await expect(dialog.locator(fills)).toHaveCount(0);
  expect(await snapshot(dialog, contours)).toEqual(sourceOutlines);
  await expect(generate).toBeEnabled();
  await outlineInk.selectOption("0");
  expect(await inks(dialog, contours)).toHaveLength(1);
  await expect(
    dialog.getByText("1 of 2 inks used", { exact: true }),
  ).toBeVisible();

  await dialog
    .getByRole("button", { name: "#62 · Maui 62", exact: true })
    .click();
  const head = await shapeAt(outline, 0.81, 0.52);
  await page.mouse.click(head.x, head.y);
  await expect(
    dialog.getByText("2 of 2 inks used", { exact: true }),
  ).toBeVisible();
  await expect(generate).toBeEnabled();

  await dialog
    .getByRole("button", { name: "#38 · Maui 38", exact: true })
    .click();
  const shell = await shapeAt(outline, 0.4, 0.48);
  await page.mouse.click(shell.x, shell.y);
  await expect(dialog.getByText(/3 of 2 inks used/)).toBeVisible();
  await expect(generate).toBeDisabled();

  await dialog.getByRole("button", { name: "Use automatic colors" }).click();
  await expect(dialog.getByText(/^[12] of 2 inks used$/)).toBeVisible();
  await expect(generate).toBeEnabled();
  await dialog.getByRole("button", { name: "Clear all fills" }).click();
  const solidOutlines = await snapshot(dialog, contours);
  await generate.click();
  await expect(dialog).toBeHidden();
  const artwork = page.locator(".artwork");
  expect(await snapshot(artwork, contours)).toEqual(solidOutlines);
  await expect(artwork.locator(fills)).toHaveCount(0);
  expect((await saveBackup(page)).shapeOutline).toBe(0);
});
