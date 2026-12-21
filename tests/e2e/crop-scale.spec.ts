import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Project } from "../../src/types";
import { step, studio } from "./helpers";

const readoutName = "Estimated face width on paper";

async function saveBackup(page: Page): Promise<Project> {
  const save = page.getByRole("button", { name: "Save project", exact: true });
  await save.click();
  await expect(page.getByRole("status")).toHaveText(
    /Project saved on this device/,
  );
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const pending = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
}

test("crop face width responds to framing, paper size and rotation without applying draft edits", async ({
  page,
}) => {
  await page.goto("/");
  await studio(page);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("tests/fixtures/astronaut.png");
  await expect(page.locator(".detection-status")).toContainText(
    "1 face detected",
    { timeout: 30000 },
  );
  const readout = page.getByRole("region", { name: readoutName, exact: true });
  const center = page.getByRole("button", { name: "Center / 1×", exact: true });
  const zoom = page.getByLabel("Crop editor zoom");
  const reframe = page.getByRole("button", {
    name: "Crop & reframe",
    exact: true,
  });
  const keepCrop = page.getByRole("button", {
    name: "Keep current crop",
    exact: true,
  });

  async function measure() {
    await expect(readout).toContainText("Face 1");
    await expect(readout).toContainText(/\d+\.\d cm.*\d+\.\d dot pitches/s);
    const text = await readout.innerText();
    return {
      cm: Number(text.match(/(\d+\.\d) cm/)?.[1]),
      pitches: Number(text.match(/(\d+\.\d) dot pitches/)?.[1]),
    };
  }

  await center.click();
  const centered = await measure();
  await zoom.fill("1.25");
  const closer = await measure();
  expect(closer.cm).toBeGreaterThan(centered.cm);
  expect(closer.pitches).toBeGreaterThan(centered.pitches);
  expect(Math.abs(closer.pitches - 1.25 * centered.pitches)).toBeLessThan(0.15);

  await zoom.fill("8");
  await expect(readout).toContainText("Outside crop");
  await expect(readout).not.toContainText(/\d+\.\d cm/);

  await center.click();
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
  await page.getByRole("button", { name: "Template", exact: true }).click();
  await page.getByRole("button", { name: "Leave blank", exact: true }).click();
  await page.locator(".artwork [data-cell]").first().click();
  const beforeDraft = await saveBackup(page);
  expect(Object.values(beforeDraft.edits)).toEqual([-1]);
  const open = page.getByRole("button", { name: "Open", exact: true });
  await open.click();

  await step(page, 1);
  await reframe.click();
  expect(await measure()).toEqual(centered);
  await zoom.fill("1.25");
  expect(await measure()).toEqual(closer);
  await keepCrop.click();
  const afterDraft = await saveBackup(page);
  for (const key of [
    "framing",
    "settings",
    "originalFile",
    "image",
    "art",
    "edits",
  ] as const) {
    expect(afterDraft[key]).toEqual(beforeDraft[key]);
  }
  await open.click();

  await step(page, 3);
  await page.getByLabel("Page size", { exact: true }).selectOption("8 × 10 in");
  await step(page, 1);
  await reframe.click();
  await center.click();
  const largerPaper = await measure();
  expect(largerPaper.cm).toBeGreaterThan(centered.cm);
  await keepCrop.click();

  await step(page, 1);
  await page.getByRole("button", { name: "Rotate 90°", exact: true }).click();
  await reframe.click();
  await center.click();
  const rotated = await measure();
  expect(rotated.pitches).not.toBe(largerPaper.pitches);
  expect(rotated.cm).not.toBe(largerPaper.cm);

  const cropArea = page.getByRole("application", { name: /Crop area/ });
  for (let nudge = 0; nudge < 5; nudge++) {
    await cropArea.press("Shift+ArrowLeft");
  }
  await expect(readout).toContainText("Partly outside crop");
  const clipped = await measure();
  expect(clipped.pitches).toBeLessThan(rotated.pitches);
  expect(clipped.cm).toBeLessThan(rotated.cm);
});

test("crop face width is omitted when local analysis detects no face", async ({
  page,
}) => {
  await page.goto("/");
  await studio(page);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("tests/fixtures/chelsea.png");
  await expect(page.locator(".detection-status")).toContainText(
    "suggested category",
    { timeout: 30000 },
  );
  await expect(
    page.getByRole("region", { name: readoutName, exact: true }),
  ).toHaveCount(0);
});
