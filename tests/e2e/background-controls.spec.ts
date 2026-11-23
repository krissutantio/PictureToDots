import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { dotMarks } from "../../src/dots";
import { geometry } from "../../src/processing";
import type { Project } from "../../src/types";
import { step, studio } from "./helpers";

test("subject background dot reduction is independent of tone smoothing", async ({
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
  await page
    .getByRole("button", { name: "Preview suggested crop", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
  await page.getByLabel("Maximum colors", { exact: true }).fill("12");
  await page
    .getByLabel("Conversion priority", { exact: true })
    .selectOption("Subject Silhouette");
  await step(page, 3);

  const tone = page.getByLabel("Background tone smoothing", { exact: true });
  const reduction = page.getByLabel("Background dot reduction", {
    exact: true,
  });
  const save = page.getByRole("button", { name: "Save project", exact: true });
  const projects = page.getByRole("button", {
    name: "My Projects",
    exact: true,
  });
  async function saveBackup(): Promise<Project> {
    await save.click();
    await expect(page.getByText("Project saved on this device")).toBeVisible();
    await projects.click();
    const pending = page.waitForEvent("download");
    await page.getByTitle("Export project backup").click();
    return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
  }

  const originalSmoothing = await tone.inputValue();
  await expect(reduction).toHaveValue(originalSmoothing);
  const legacyFallback = await saveBackup();
  expect(legacyFallback.settings.backgroundDotReduction).toBeUndefined();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 3);

  await tone.fill("26");
  await expect(reduction).toHaveValue(originalSmoothing);
  await tone.fill(originalSmoothing);
  await page.getByRole("button", { name: "Template", exact: true }).click();
  await expect(save).toBeEnabled();
  await page.locator(".legend button").last().click();
  await page.locator(".artwork [data-cell]").first().click();
  const quieter = await saveBackup();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 3);
  await reduction.fill("0");
  await expect(tone).toHaveValue(originalSmoothing);
  const fuller = await saveBackup();

  expect(quieter.settings.backgroundDotReduction).toBe(
    Number(originalSmoothing),
  );
  expect(quieter.art).toEqual(legacyFallback.art);
  expect(fuller.settings).toEqual({
    ...quieter.settings,
    backgroundDotReduction: 0,
  });
  expect(fuller.originalFile).toEqual(quieter.originalFile);
  expect(fuller.framing).toEqual(quieter.framing);
  expect(Object.keys(quieter.edits)).toHaveLength(1);
  expect(fuller.edits).toEqual(quieter.edits);
  expect(fuller.art!.palette).toEqual(quieter.art!.palette);
  expect(fuller.art!.assignments).toEqual(quieter.art!.assignments);
  const quietField = quieter.art!.dotField!;
  expect(fuller.art!.dotField!.assignments).toEqual(quietField.assignments);
  expect(fuller.art!.dotField!.backgroundQuietV1!.every((v) => v === 0)).toBe(
    true,
  );

  const g = geometry(quieter.settings, quieter.art!.width, quieter.art!.height);
  const quieterMarks = dotMarks(quieter.art!, quieter.settings, g);
  const fullerMarks = dotMarks(fuller.art!, fuller.settings, g);
  const fullerById = new Map(fullerMarks.map((mark) => [mark.id, mark]));
  expect(fullerMarks.length).toBeGreaterThan(quieterMarks.length);
  for (const mark of quieterMarks)
    expect(fullerById.get(mark.id)).toEqual(mark);
  const quieterIds = new Set(quieterMarks.map((mark) => mark.id));
  for (const mark of fullerMarks) {
    if (quieterIds.has(mark.id)) continue;
    const x = Math.min(
      quietField.width - 1,
      Math.floor(
        ((mark.x - g.left) / (g.pitch * quieter.art!.width)) * quietField.width,
      ),
    );
    const y = Math.min(
      quietField.height - 1,
      Math.floor(
        ((mark.y - g.top) / (g.pitch * quieter.art!.height)) *
          quietField.height,
      ),
    );
    expect(
      quietField.backgroundQuietV1![y * quietField.width + x],
    ).toBeGreaterThan(0);
  }

  await page.reload();
  await projects.click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 3);
  await expect(reduction).toHaveValue("0");
  await expect(tone).toHaveValue(originalSmoothing);
  await page.getByRole("button", { name: "Template", exact: true }).click();
  await expect(save).toBeEnabled();
  await page.locator(".legend button").last().click();
  const recolored = page.locator(".artwork [data-cell]").nth(1);
  const recoloredId = (await recolored.getAttribute("data-cell"))!;
  expect(fuller.edits[recoloredId]).toBeUndefined();
  await recolored.click();
  await reduction.fill(originalSmoothing);
  await expect(save).toBeEnabled();
  await reduction.fill("0");
  const roundTrip = await saveBackup();
  expect(roundTrip.edits[recoloredId]).toBe(roundTrip.art!.palette.length - 1);

  await page.getByRole("button", { name: "Open", exact: true }).click();
  await step(page, 3);
  await reduction.fill(originalSmoothing);
  await page.locator(".step-toggle").nth(1).dispatchEvent("click");
  await page
    .getByRole("button", { name: "Line Art", exact: true })
    .dispatchEvent("click");
  await expect(save).toBeEnabled();
  await page.getByRole("button", { name: "Dot Art", exact: true }).click();
  const switched = await saveBackup();
  expect(switched.art!.dotField!.backgroundQuietV1).toEqual(
    quietField.backgroundQuietV1,
  );

  const old = structuredClone(roundTrip);
  old.id = "subject-with-earlier-placement";
  const assignments = old.art!.dotField!.assignments;
  assignments[0] = assignments[0] === 0 ? 1 : 0;
  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "earlier-placement.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(old)),
    });
  await step(page, 3);
  await expect(reduction).toHaveValue("0");
  await reduction.fill(originalSmoothing);
  await page.getByLabel("Dot diameter", { exact: true }).fill("3.1");
  await expect(
    page.getByText("Updated dot placement cleared earlier manual recoloring."),
  ).toBeVisible();
});
