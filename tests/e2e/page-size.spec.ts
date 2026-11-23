import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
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
    name: "Download PDF",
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
