import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { dotMarks } from "../../src/dots";
import { geometry } from "../../src/processing";
import type { Project } from "../../src/types";
import { step, studio } from "./helpers";

test("page size presets keep conversion limits and export the selected dimensions", async ({
  page,
}) => {
  await page.goto("/");
  await studio(page);
  const columns = page.getByLabel("Grid resolution", { exact: true });
  const colors = page.getByLabel("Maximum colors", { exact: true });
  await columns.selectOption("48");
  await colors.fill("12");

  await step(page, 3);
  const size = page.getByLabel("Page size", { exact: true });
  const width = page.getByLabel("Width (in)", { exact: true });
  const height = page.getByLabel("Height (in)", { exact: true });
  const minimum = page.getByLabel("Minimum usable dot (mm)", { exact: true });
  const maximum = page.getByLabel("Dot diameter", { exact: true });
  await minimum.fill("1.8");
  await maximum.fill("2.8");
  await expect(size).toHaveValue("5 × 7 in");

  await size.selectOption("US Letter · 8.5 × 11 in");
  await expect(width).toHaveValue("8.5");
  await expect(height).toHaveValue("11");
  await width.fill("9");
  await expect(size).toHaveValue("Custom");
  await size.selectOption("8 × 10 in");
  await expect(width).toHaveValue("8");
  await expect(height).toHaveValue("10");
  await expect(minimum).toHaveValue("1.8");
  await expect(maximum).toHaveValue("2.8");
  await step(page, 2);
  await expect(columns).toHaveValue("48");
  await expect(colors).toHaveValue("12");

  const pdfButton = page.getByRole("button", {
    name: "Download blank template PDF",
    exact: true,
  });
  await expect(pdfButton).toBeEnabled();
  const pending = page.waitForEvent("download");
  await pdfButton.click();
  const pdf = await PDFDocument.load(
    await readFile((await (await pending).path())!),
  );
  expect(pdf.getPage(0).getSize()).toEqual({ width: 576, height: 720 });

  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    /Project saved on this device/,
  );
  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 3);
  await expect(size).toHaveValue("8 × 10 in");
  await expect(minimum).toHaveValue("1.8");
  await expect(maximum).toHaveValue("2.8");
  await step(page, 2);
  await expect(columns).toHaveValue("48");
  await expect(colors).toHaveValue("12");
});

test("page size comparison preserves the original and predicts an explicit resize", async ({
  page,
}, testInfo) => {
  const source = "tests/fixtures/astronaut.png";
  await page.goto("/");
  await studio(page);
  await page.locator("input[type=file]").first().setInputFiles(source);
  await expect(page.locator(".detection-status")).toContainText(
    "1 face detected",
    { timeout: 30000 },
  );
  await page.getByRole("button", { name: "Center / 1×", exact: true }).click();
  await page
    .getByRole("button", { name: "Move crop right", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
  await page.getByLabel("Grid resolution", { exact: true }).selectOption("48");
  await page.getByLabel("Maximum colors", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Template", exact: true }).click();
  const save = page.getByRole("button", { name: "Save project", exact: true });
  await expect(save).toBeEnabled();
  await page.getByRole("button", { name: "Leave blank", exact: true }).click();
  await page.locator(".artwork [data-cell]").first().click();

  const size = page.getByLabel("Page size", { exact: true });
  const compare = page.getByRole("button", {
    name: "Compare page sizes",
    exact: true,
  });
  const dialog = page.getByRole("dialog", {
    name: "Compare page sizes",
    exact: true,
  });
  const currentCount = dialog.getByTestId("page-size-current-count");
  const previewCount = dialog.getByTestId("page-size-preview-count");
  const open = page.getByRole("button", { name: "Open", exact: true });

  async function saveBackup(): Promise<Project> {
    await save.click();
    await expect(page.getByRole("status")).toHaveText(
      /Project saved on this device/,
    );
    await page
      .getByRole("button", { name: "My Projects", exact: true })
      .click();
    const pending = page.waitForEvent("download");
    await page.getByTitle("Export project backup").click();
    return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
  }

  function countDots({ art, settings, edits }: Project) {
    if (!art) throw new Error("Expected saved artwork");
    return dotMarks(
      art,
      settings,
      geometry(settings, art.width, art.height),
    ).filter(
      (mark) =>
        (edits[mark.id] ??
          edits[mark.cell] ??
          mark.color ??
          art.assignments[mark.cell]) >= 0,
    ).length;
  }

  const original = await saveBackup();
  expect(Object.values(original.edits)).toEqual([-1]);
  expect(original.originalFile?.data.split(",")[1]).toBe(
    (await readFile(source)).toString("base64"),
  );
  await open.click();
  await step(page, 3);
  await expect(size).toHaveValue("5 × 7 in");
  await compare.click();
  await expect(dialog).toBeVisible();
  await expect(currentCount).toHaveText(
    `${countDots(original).toLocaleString()} dots`,
  );
  await expect(previewCount).toHaveText(/\d/);
  for (const label of ["Current", "Preview"]) {
    await expect(
      dialog.getByRole("img", { name: `${label} colored page` }),
    ).toBeVisible();
    const detail = dialog.getByRole("img", {
      name: `${label} 2 × 2 inch detail`,
    });
    await expect(detail).toBeVisible();
    await expect(detail.locator("svg")).toHaveAttribute(
      "viewBox",
      /^\S+ \S+ 144 144$/,
    );
  }
  const comparedCount = Number(
    (await previewCount.innerText()).replace(/\D/g, ""),
  );
  expect(comparedCount).toBeGreaterThan(0);
  await page.screenshot({
    path: testInfo.outputPath("page-size-comparison.png"),
  });
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: testInfo.outputPath("page-size-comparison-mobile.png"),
  });
  await page.setViewportSize(desktop);

  const pending = page.waitForEvent("download");
  await dialog
    .getByRole("button", {
      name: "Download actual-size comparison PDF",
      exact: true,
    })
    .click();
  const proof = await pending;
  await proof.saveAs(testInfo.outputPath("page-size-comparison.pdf"));
  const pdf = await PDFDocument.load(await readFile((await proof.path())!));
  expect(pdf.getPages().map((paper) => paper.getSize())).toEqual([
    { width: 360, height: 504 },
    { width: 576, height: 720 },
  ]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(size).toHaveValue("5 × 7 in");

  const afterPreview = await saveBackup();
  for (const key of [
    "settings",
    "originalFile",
    "image",
    "framing",
    "importanceStrokes",
    "edits",
    "art",
  ] as const) {
    expect(afterPreview[key]).toEqual(original[key]);
  }

  await open.click();
  await step(page, 3);
  await compare.click();
  await expect(previewCount).toHaveText(
    `${comparedCount.toLocaleString()} dots`,
  );
  await dialog
    .getByRole("button", { name: "Use 8 × 10 in", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(size).toHaveValue("8 × 10 in");
  const resized = await saveBackup();
  expect(resized.settings).toEqual({
    ...original.settings,
    width: 8,
    height: 10,
  });
  expect(resized.originalFile).toEqual(original.originalFile);
  expect(resized.framing).toEqual(original.framing);
  expect(resized.edits).toEqual({});
  expect(countDots(resized)).toBe(comparedCount);
});

test("page size comparison and resize both restore a matching cached dot edit", async ({
  page,
}) => {
  await page.goto("/");
  await studio(page, 3);
  const size = page.getByLabel("Page size", { exact: true });
  const save = page.getByRole("button", { name: "Save project", exact: true });
  const dotCount = page
    .getByText("Coloring dots", { exact: true })
    .locator("..")
    .locator("dd");
  await size.selectOption("8 × 10 in");
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  await expect(save).toBeEnabled();
  const count = Number((await dotCount.innerText()).replace(/\D/g, ""));
  expect(count).toBeGreaterThan(1);
  const firstMark = page.locator(".artwork [data-cell]").first();
  const markId = await firstMark.getAttribute("data-cell");
  const mark = page.locator(`.artwork [data-cell="${markId}"] circle`);
  await expect(mark).not.toHaveAttribute("fill", "white");
  await page.getByRole("button", { name: "Leave blank", exact: true }).click();
  await mark.click();
  await expect(mark).toHaveAttribute("fill", "white");
  const editedCount = (count - 1).toLocaleString();
  await expect(dotCount).toHaveText(editedCount);

  // Switching modes saves the completed 8 × 10 Dot Art variant and its edit.
  await step(page, 2);
  await page.getByRole("button", { name: "Line Art", exact: true }).click();
  await expect(page.locator(".artwork [data-region]").first()).toBeVisible();
  await step(page, 3);
  await size.selectOption("5 × 7 in");
  await step(page, 2);
  await page.getByRole("button", { name: "Dot Art", exact: true }).click();
  await step(page, 3);
  const compare = page.getByRole("button", {
    name: "Compare page sizes",
    exact: true,
  });
  await expect(compare).toBeEnabled();
  await compare.click();

  const dialog = page.getByRole("dialog", { name: "Compare page sizes" });
  await expect(dialog.getByTestId("page-size-preview-count")).toHaveText(
    `${editedCount} dots`,
  );
  const previewMark = dialog
    .getByRole("img", { name: "Preview colored page" })
    .locator(`[data-cell="${markId}"] circle`);
  await expect(previewMark).toHaveAttribute("fill", "white");
  await dialog
    .getByRole("button", { name: "Use 8 × 10 in", exact: true })
    .click();
  await expect(size).toHaveValue("8 × 10 in");
  await expect(dotCount).toHaveText(editedCount);
  await expect(mark).toHaveAttribute("fill", "white");
});
