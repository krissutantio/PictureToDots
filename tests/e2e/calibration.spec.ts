import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Palette, Project } from "../../src/types";
import { studio } from "./helpers";

async function syntheticChart(page: Page) {
  const png = await page.evaluate(() => {
    const chart = document.createElement("canvas");
    chart.width = 540;
    chart.height = 624;
    const ctx = chart.getContext("2d")!;
    ctx.fillStyle = "#cccccc";
    ctx.fillRect(0, 0, chart.width, chart.height);
    // The remaining sheet cells deliberately stay at the paper-reference value.
    for (const [column, color] of ["#285078", "#785028"].entries()) {
      ctx.fillStyle = color;
      ctx.fillRect(column * 108 + 23, 19, 62, 30);
    }
    return chart.toDataURL("image/png").split(",")[1];
  });
  return {
    name: "synthetic-sheet-2.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  };
}

async function exportPalette(page: Page): Promise<Palette> {
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export palette", exact: true })
    .click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

async function exportProject(page: Page): Promise<Project> {
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Project saved");
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

async function chooseFile(
  page: Page,
  button: string,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  const picker = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await picker).setFiles(file);
}

test("calibration reviews sampled colors before applying only chosen swatches", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await studio(page);
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  await page.getByRole("button", { name: "Leave blank", exact: true }).click();
  const firstMark = page.locator(".artwork [data-cell]").first();
  await firstMark.click();
  await expect(firstMark.locator("circle")).toHaveAttribute("fill", "white");
  const original = await exportProject(page);
  expect(Object.values(original.edits)).toEqual([-1]);
  await page.getByRole("button", { name: "Open", exact: true }).click();

  const markers = page.getByRole("button", {
    name: "Marker Sets",
    exact: true,
  });
  const create = page.getByRole("button", { name: "Create", exact: true });
  await markers.click();
  const initialPalette = await exportPalette(page);
  const plot = await syntheticChart(page);
  const sheet = page.getByRole("combobox", {
    name: "Chart sheet",
    exact: true,
  });
  const review = page.getByRole("dialog", {
    name: "Review calibration swatches",
  });
  const apply = review.getByRole("button", {
    name: "Apply reviewed swatches",
    exact: true,
  });
  const reviewed = (code: string) =>
    review.getByLabel(`Reviewed color for Marker #${code}`, { exact: true });
  const include = (code: string) =>
    review.getByRole("checkbox", {
      name: `Apply Marker #${code}`,
      exact: true,
    });
  const sample = () => chooseFile(page, "Sample cropped scan", plot);

  await sheet.selectOption("2");
  await sample();
  await expect(review).toBeVisible();
  await expect(reviewed("61")).toHaveValue("#326496");
  await expect(reviewed("62")).toHaveValue("#966432");
  await expect(reviewed("63")).toHaveValue("#ffffff");
  await expect(include("63")).not.toBeChecked();
  await reviewed("61").fill("#oops");
  await expect(apply).toBeDisabled();
  await review
    .getByRole("button", { name: "Reset Marker #61 to sampled color" })
    .click();
  await expect(reviewed("61")).toHaveValue("#326496");
  await reviewed("61").fill("#708090");
  await review
    .getByRole("button", { name: "Cancel calibration review" })
    .click();
  await expect(review).toBeHidden();
  expect(await exportPalette(page)).toEqual(initialPalette);
  await create.click();
  const afterCancel = await exportProject(page);
  expect(afterCancel.art).toEqual(original.art);
  expect(afterCancel.edits).toEqual(original.edits);
  expect(afterCancel.palette).toEqual(original.palette);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await markers.click();

  await sheet.selectOption("1");
  await sample();
  await expect(reviewed("1")).toHaveValue("#326496");
  await include("1").check();
  await include("2").uncheck();
  await review
    .getByLabel("Paper / calibration profile")
    .fill("Warm sketch paper");
  await review.getByLabel("Lighting").fill("Indirect daylight");
  await review
    .getByLabel("Capture conditions")
    .fill("Flat scan after 24 hours");
  await apply.click();
  await expect(review).toBeHidden();
  const firstSheet = await exportPalette(page);
  expect(firstSheet.markers).toEqual(
    initialPalette.markers.map((marker) =>
      marker.code === "1" ? { ...marker, hex: "#326496" } : marker,
    ),
  );

  await sheet.selectOption("2");
  await sample();
  await expect(reviewed("61")).toHaveValue("#326496");
  await include("61").check();
  await include("62").uncheck();
  await reviewed("61").fill("#708090");
  await review.getByLabel("Lighting").fill("Neutral lamps");
  await review.getByLabel("Capture conditions").fill("Locked white balance");
  await page.screenshot({
    path: testInfo.outputPath("calibration-review.png"),
  });
  await apply.click();
  await expect(review).toBeHidden();
  const calibrated = await exportPalette(page);
  expect(calibrated.markers).toEqual(
    firstSheet.markers.map((marker) =>
      marker.code === "61" ? { ...marker, hex: "#708090" } : marker,
    ),
  );
  expect(calibrated.verified).toBe(initialPalette.verified);
  expect(calibrated.paper).toBe("Warm sketch paper");
  const captures = calibrated.calibration?.captures;
  expect(captures).toHaveLength(2);
  expect(captures).toEqual(
    expect.arrayContaining([
      {
        sheet: 1,
        paper: "Warm sketch paper",
        lighting: "Indirect daylight",
        conditions: "Flat scan after 24 hours",
        markerIds: ["ohuhu-maui-1"],
      },
      {
        sheet: 2,
        paper: "Warm sketch paper",
        lighting: "Neutral lamps",
        conditions: "Locked white balance",
        markerIds: ["ohuhu-maui-61"],
      },
    ]),
  );
  await create.click();
  const updated = await exportProject(page);
  expect(updated.palette).toEqual(calibrated);
  expect(updated.image).toBe(original.image);
  expect(updated.settings).toEqual(original.settings);
  expect(updated.edits).toEqual({});

  await markers.click();
  for (const [name, palette] of [
    ["legacy-palette.json", initialPalette],
    ["calibrated-palette.json", calibrated],
  ] as const) {
    await chooseFile(page, "Import palette JSON", {
      name,
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(palette)),
    });
    await expect(
      page.getByLabel("Paper / calibration profile", { exact: true }),
    ).toHaveValue(palette.paper);
    expect(await exportPalette(page)).toEqual(palette);
  }
});
