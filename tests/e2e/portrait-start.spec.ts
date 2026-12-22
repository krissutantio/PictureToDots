import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { studio } from "./helpers";

test("portrait starting point is opt-in, preserves framing, and reopens its artwork", async ({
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

  const priority = page.getByLabel("Conversion priority", { exact: true });
  const difficulty = page.getByLabel("Difficulty", { exact: true });
  const resolution = page.getByLabel("Grid resolution", { exact: true });
  const budget = page.getByLabel("Maximum colors", { exact: true });
  const width = page.getByLabel("Width (in)", { exact: true });
  const height = page.getByLabel("Height (in)", { exact: true });
  const save = page.getByRole("button", { name: "Save project", exact: true });
  const marks = page.locator(".artwork [data-cell]");
  const markIDs = () =>
    marks.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-cell")),
    );
  const shortcut = page.getByRole("button", {
    name: "Portrait Simplification · 8 × 10 in",
    exact: true,
  });
  const backup = async () => {
    await expect(save).toBeEnabled();
    await save.click();
    await page
      .getByRole("button", { name: "My Projects", exact: true })
      .click();
    const pending = page.waitForEvent("download");
    await page.getByTitle("Export project backup").click();
    return JSON.parse(await readFile((await (await pending).path())!, "utf8"));
  };

  await expect(priority).toHaveValue("Color Accuracy");
  await expect(shortcut).toHaveAttribute("aria-pressed", "false");
  await expect(width).toHaveValue("5");
  await expect(height).toHaveValue("7");

  await difficulty.selectOption("Expert");
  await resolution.selectOption("48");
  await budget.fill("17");
  await page
    .getByRole("button", {
      name: "Feature Preservation portrait preset",
      exact: true,
    })
    .click();
  await expect(priority).toHaveValue("Feature Preservation");
  await expect(difficulty).toHaveValue("Expert");
  await expect(resolution).toHaveValue("48");
  await expect(budget).toHaveValue("17");
  await expect(width).toHaveValue("5");
  await expect(height).toHaveValue("7");

  const before = await backup();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(marks.first()).toBeVisible();
  const originalMarks = await markIDs();
  await shortcut.click();
  await expect(priority).toHaveValue("Portrait Simplification");
  await expect(difficulty).toHaveValue("Advanced");
  await expect(resolution).toHaveValue("36");
  await expect(budget).toHaveValue("12");
  await expect(width).toHaveValue("8");
  await expect(height).toHaveValue("10");
  await expect(shortcut).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Review portrait crop", exact: true }),
  ).toBeVisible();
  await expect(save).toBeEnabled();
  await expect(marks.first()).toBeVisible();
  const portraitMarks = await markIDs();
  const portraitSVG = await page.locator(".artwork").innerHTML();
  await page.getByRole("button", { name: "Undo edit", exact: true }).click();
  await expect(priority).toHaveValue("Feature Preservation");
  await expect(save).toBeEnabled();
  expect(await markIDs()).toEqual(originalMarks);
  await page.getByRole("button", { name: "Redo edit", exact: true }).click();
  await expect(priority).toHaveValue("Portrait Simplification");
  await expect(save).toBeEnabled();
  expect(await markIDs()).toEqual(portraitMarks);
  const after = await backup();
  expect(after.settings).toMatchObject({
    mode: "dots",
    priority: "Portrait Simplification",
    difficulty: "Advanced",
    columns: 36,
    colors: 12,
    width: 8,
    height: 10,
    minRegion: 10,
    smoothing: 1,
  });
  expect(after.framing).toEqual(before.framing);
  expect(after.originalFile).toEqual(before.originalFile);
  expect(after.art.palette.length).toBeLessThanOrEqual(12);
  expect(after.art.dotField.portraitV3).toBeDefined();

  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(marks.first()).toBeVisible();
  expect(await markIDs()).toEqual(portraitMarks);
  expect(await page.locator(".artwork").innerHTML()).toBe(portraitSVG);
  await expect(priority).toHaveValue("Portrait Simplification");
  await expect(shortcut).toHaveAttribute("aria-pressed", "true");
});
