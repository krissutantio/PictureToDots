import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import type { Project } from "../../src/types";
import { step, studio, shapeTools } from "./helpers";

const artwork = (page: Page) => page.locator(".artwork svg");
const marks = (page: Page) => artwork(page).locator("[data-cell]");
const mask = (page: Page) => page.getByLabel("Shape mask", { exact: true });
const pdfButton = (page: Page) =>
  page.getByRole("button", {
    name: "Download blank template PDF",
    exact: true,
  });

async function setup(page: Page) {
  await page.goto("/");
  await studio(page);
  await page
    .getByLabel("Conversion priority", { exact: true })
    .selectOption("Color Accuracy");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("tests/fixtures/astronaut.png");
  await page.getByRole("button", { name: "Center / 1×", exact: true }).click();
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
  await step(page, 3);
  await page.getByLabel("Page size", { exact: true }).selectOption("8 × 10 in");
  await step(page, 2);
  await page.getByLabel("Grid resolution", { exact: true }).selectOption("36");
  await page.getByLabel("Maximum colors", { exact: true }).fill("12");
  await expect(pdfButton(page)).toBeEnabled();
  await shapeTools(page);
}

async function backup(page: Page): Promise<Project> {
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Project saved on this device",
  );
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  const file = await pending;
  return JSON.parse(await readFile((await file.path())!, "utf8"));
}

test("Shape mask is opt-in, preserves regular mark identity and imports an exact backup", async ({
  page,
}, testInfo) => {
  await setup(page);
  await expect(mask(page)).toHaveValue("off");
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  const original = await artwork(page).innerHTML();

  await mask(page).selectOption("threshold");
  await expect(
    page.getByRole("button", { name: "Shape-first dots", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByLabel("Conversion priority", { exact: true }),
  ).toBeDisabled();
  await expect(pdfButton(page)).toBeEnabled();
  const threshold = await artwork(page).innerHTML();
  expect(threshold).not.toBe(original);
  const thresholdCount = await marks(page).count();

  await page.getByRole("button", { name: "Undo edit", exact: true }).click();
  await expect(mask(page)).toHaveValue("off");
  expect(await artwork(page).innerHTML()).toBe(original);
  await page.getByRole("button", { name: "Redo edit", exact: true }).click();
  await expect(mask(page)).toHaveValue("threshold");
  await expect(marks(page)).toHaveCount(thresholdCount);

  await page.getByLabel("Mask threshold", { exact: true }).fill("70");
  await expect(pdfButton(page)).toBeEnabled();
  expect(await marks(page).count()).toBeLessThan(thresholdCount);
  await mask(page).selectOption("dither");
  await expect(pdfButton(page)).toBeEnabled();
  await expect(page.getByLabel("Speck removal", { exact: true })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: testInfo.outputPath("mask-dither-studio.png"),
  });

  await page.getByRole("button", { name: "Template", exact: true }).click();
  const markCount = await marks(page).count();
  const pending = page.waitForEvent("download");
  await pdfButton(page).click();
  const pdf = await PDFDocument.load(
    await readFile((await (await pending).path())!),
  );
  expect(pdf.getPage(0).getSize()).toEqual({ width: 576, height: 720 });
  const svgPending = page.waitForEvent("download");
  await page.getByRole("button", { name: "SVG", exact: true }).click();
  const svg = await readFile((await (await svgPending).path())!, "utf8");
  expect(svg.match(/data-cell=/g)).toHaveLength(markCount);
  const pngPending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "PNG · 300 dpi", exact: true })
    .click();
  const png = await readFile((await (await pngPending).path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2400, 3000]);

  const saved = await backup(page);
  expect(saved.settings.shapeMask).toMatchObject({
    version: 1,
    mode: "dither",
    threshold: 0.7,
  });
  expect(saved.settings).toMatchObject({
    columns: 36,
    colors: 12,
    width: 8,
    height: 10,
  });
  expect(saved.art?.shapeMaskVersion).toBe(1);
  expect(saved.art?.dotField).toBeUndefined();
  expect(saved.art?.assignments.filter((ink) => ink >= 0)).toHaveLength(
    markCount,
  );
  expect(saved.art?.assignments).toContain(-1);
  expect(saved.originalFile?.data.split(",")[1]).toBe(
    (await readFile("tests/fixtures/astronaut.png")).toString("base64"),
  );

  await page
    .locator('input[type="file"][accept=".json"]')
    .first()
    .setInputFiles({
      name: "shape-mask-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
  await expect(page.getByRole("status")).toContainText("Backup imported");
  await step(page, 2);
  await expect(mask(page)).toHaveValue("dither");
  await expect(marks(page)).toHaveCount(markCount);
});

test("Shape mask reference spacing uses its own opt-in and persists the detail occupancy", async ({
  page,
}) => {
  await setup(page);
  await mask(page).selectOption("threshold");
  const adaptive = page.getByLabel("Use reference spacing for this mask", {
    exact: true,
  });
  await expect(adaptive).not.toBeChecked();
  await expect(pdfButton(page)).toBeEnabled();
  const regularCount = await marks(page).count();
  await adaptive.check();
  await expect(pdfButton(page)).toBeEnabled();
  expect(await marks(page).count()).not.toBe(regularCount);
  const saved = await backup(page);
  expect(saved.settings.shapeMask?.adaptive).toBe(1);
  const field = saved.art?.dotField;
  expect(field?.shapeMaskV1).toHaveLength(field!.width * field!.height);
  expect(
    field?.shapeMaskV1?.every(
      (value, index) => value === Number(field.assignments[index] >= 0),
    ),
  ).toBe(true);

  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 2);
  await expect(mask(page)).toHaveValue("threshold");
  await expect(adaptive).toBeChecked();
  await expect(pdfButton(page)).toBeEnabled();
});

test("Subject-aware dither allows manual correction, zero reduction and an exact backup", async ({
  page,
}) => {
  await setup(page);
  const subjectAware = page.getByRole("checkbox", {
    name: "Subject-aware dither",
  });
  const reduction = page.getByLabel("Background dot reduction", {
    exact: true,
  });
  const colored = page.getByRole("button", { name: "Colored", exact: true });
  await mask(page).selectOption("threshold");
  await expect(subjectAware).toHaveCount(0);
  await mask(page).selectOption("dither");
  await expect(subjectAware).not.toBeChecked();
  await colored.click();
  await expect(pdfButton(page)).toBeEnabled();
  const original = await artwork(page).innerHTML();
  const originalMarks = await marks(page).count();

  await subjectAware.check();
  await reduction.fill("0");
  await expect(pdfButton(page)).toBeEnabled();
  expect(await artwork(page).innerHTML()).toBe(original);
  await subjectAware.uncheck();
  await expect(reduction).toHaveCount(0);
  expect(await artwork(page).innerHTML()).toBe(original);

  await subjectAware.check();
  await reduction.fill("100");
  await expect(pdfButton(page)).toBeEnabled();
  // A fallback preview can be ready before local subject detection finishes.
  await expect
    .poll(async () => (await marks(page).count()) || Infinity, {
      timeout: 30_000,
    })
    .toBeLessThan(originalMarks);
  await expect(pdfButton(page)).toBeEnabled();
  await page.getByRole("button", { name: "Edit importance map" }).click();
  const importance = page.getByRole("img", {
    name: "Importance map; drag to paint priority",
  });
  await importance.click();
  await expect(
    page.getByRole("button", { name: "Undo brush stroke" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Undo edit" }).click();
  await expect(
    page.getByRole("button", { name: "Undo brush stroke" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Redo edit" }).click();
  await expect(
    page.getByRole("button", { name: "Undo brush stroke" }),
  ).toBeEnabled();
  await colored.click();
  await expect(pdfButton(page)).toBeEnabled();
  const corrected = await artwork(page).innerHTML();

  const saved = await backup(page);
  expect(saved.settings.shapeMask).toMatchObject({
    mode: "dither",
    subjectAwareV1: 1,
  });
  expect(saved.settings.backgroundDotReduction).toBe(100);
  expect(saved.importanceStrokes).toHaveLength(1);
  await page
    .locator('input[type="file"][accept=".json"]')
    .first()
    .setInputFiles({
      name: "subject-aware-mask-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(saved)),
    });
  await expect(page.getByRole("status")).toContainText("Backup imported");
  await step(page, 2);
  await expect(subjectAware).toBeChecked();
  await expect(reduction).toHaveValue("100");
  await expect(pdfButton(page)).toBeEnabled();
  expect(await artwork(page).innerHTML()).toBe(corrected);
  await subjectAware.uncheck();
  await expect(pdfButton(page)).toBeEnabled();
  expect(await artwork(page).innerHTML()).toBe(original);
});
