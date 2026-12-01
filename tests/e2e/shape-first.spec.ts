import { readFile, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import type { Project } from "../../src/types";
import { step, studio } from "./helpers";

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

test("shape-first dots preview, fill independent turtle regions, and survive reopening", async ({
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

  const launch = page.getByRole("button", {
    name: /^(Edit shape-first dots|Shape-first dots)$/,
  });
  const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
  const outline = dialog.getByRole("img", { name: "Selectable shape outline" });
  const preview = dialog.getByRole("img", {
    name: "Colored shape-first dot preview",
  });
  const generate = dialog.getByRole("button", {
    name: "Generate shape-first dots",
  });
  const region = dialog.getByRole("combobox", { name: "Region", exact: true });
  const ink = dialog.getByRole("combobox", { name: "Region ink", exact: true });
  const artwork = page.locator(".artwork");
  const contours = '[data-shape-kind="outline"]';
  const fills = '[data-shape-kind="fill"]';
  const snapshot = (root: ReturnType<Page["locator"]>, selector: string) =>
    root
      .locator(selector)
      .evaluateAll((nodes) => nodes.map((node) => node.outerHTML));
  async function selectRegionAt(x: number, y: number) {
    const point = await outline.evaluate(
      (element, { x, y }) => {
        const svg = element as unknown as SVGSVGElement;
        const view = svg.viewBox.baseVal;
        const point = new DOMPoint(
          view.width * x,
          view.height * y,
        ).matrixTransform(svg.getScreenCTM()!);
        return { x: point.x, y: point.y };
      },
      { x, y },
    );
    await page.mouse.click(point.x, point.y);
    return region.inputValue();
  }

  await launch.click();
  await expect(outline).toBeVisible();
  await expect(preview.locator(contours).first()).toBeVisible();
  await expect(preview.locator(fills)).toHaveCount(0);
  await expect(artwork.locator(contours)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("turtle-outline-preview.png"),
  });
  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(artwork.locator(contours).first()).toBeVisible();
  await expect(artwork.locator(fills)).toHaveCount(0);
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  const outlineMarks = await snapshot(artwork, contours);
  expect(outlineMarks.length).toBeGreaterThan(30);
  await page.screenshot({
    path: testInfo.outputPath("turtle-outline-page.png"),
  });
  await artwork.locator("svg").screenshot({
    path: testInfo.outputPath("turtle-outline-art.png"),
  });

  await launch.click();
  await expect(outline).toBeVisible();
  const head = await selectRegionAt(0.81, 0.52);
  await ink.selectOption({ label: "#62 · Maui 62" });
  const yellowBand = await selectRegionAt(0.4, 0.48);
  expect(yellowBand).not.toBe(head);
  await ink.selectOption({ label: "#38 · Maui 38" });
  const blankBand = await selectRegionAt(0.465, 0.48);
  expect(new Set([head, yellowBand, blankBand]).size).toBe(3);
  await expect(ink).toHaveValue("");
  const eye = await selectRegionAt(0.86, 0.453);
  expect([head, yellowBand, blankBand]).not.toContain(eye);
  const regionMarks = (id: string) => `${fills}[data-shape-region="${id}"]`;
  await expect(preview.locator(regionMarks(head)).first()).toBeVisible();
  await expect(preview.locator(regionMarks(yellowBand)).first()).toBeVisible();
  await expect(preview.locator(regionMarks(blankBand))).toHaveCount(0);
  await expect(artwork.locator(fills)).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("turtle-filled-preview.png"),
  });
  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(
    artwork.locator(regionMarks(head)).first().locator("circle"),
  ).toHaveAttribute("fill", "#54a646");
  await expect(
    artwork.locator(regionMarks(yellowBand)).first().locator("circle"),
  ).toHaveAttribute("fill", "#faea53");
  await expect(artwork.locator(regionMarks(blankBand))).toHaveCount(0);
  expect(await snapshot(artwork, contours)).toEqual(outlineMarks);
  const filledMarks = await snapshot(artwork, fills);
  await page.getByRole("button", { name: "Undo edit", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(0);
  await page.getByRole("button", { name: "Redo edit", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(filledMarks.length);
  expect(await snapshot(artwork, fills)).toEqual(filledMarks);
  await page.screenshot({
    path: testInfo.outputPath("turtle-colored-page.png"),
  });
  await artwork.locator("svg").screenshot({
    path: testInfo.outputPath("turtle-colored-art.png"),
  });

  await page.getByRole("button", { name: "Template", exact: true }).click();
  await expect(artwork.locator(contours).first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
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
  expect(saved.shapeFills).toHaveProperty(head);
  expect(saved.shapeFills).toHaveProperty(yellowBand);
  expect(saved.shapeFills).not.toHaveProperty(blankBand);
  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  await expect(artwork.locator(fills)).toHaveCount(filledMarks.length);
  expect(await snapshot(artwork, contours)).toEqual(outlineMarks);
  expect(await snapshot(artwork, fills)).toEqual(filledMarks);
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
      const launch = page.getByRole("button", {
        name: "Shape-first dots",
        exact: true,
      });
      await expect(launch).toBeEnabled();
      const artwork = page.locator(".artwork svg");
      await expect(
        page.getByRole("button", { name: "Download PDF", exact: true }),
      ).toBeEnabled();
      const original = await artwork.innerHTML();
      await launch.click();
      const dialog = page.getByRole("dialog", { name: "Shape-first dots" });
      await expect(
        dialog.getByRole("img", { name: "Selectable shape outline" }),
      ).toBeVisible();
      await expect(
        dialog.locator('[data-shape-kind="outline"]').first(),
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`${photo}-${grid}-shape-preview.png`),
      });
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dialog).toBeHidden();
      expect(await artwork.innerHTML()).toBe(original);
    }
  });
}

test("a new upload can go directly from crop to shape design", async ({
  page,
}) => {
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
  await generate.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.locator('.artwork [data-shape-kind="outline"]').first(),
  ).toBeVisible();
});
