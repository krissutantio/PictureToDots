import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { CropFrame } from "../../src/subject-types";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function reopen(page: Page) {
  await page.reload();
  await button(page, "My Projects").click();
  await button(page, "Open").click();
  await expect(page.locator(".artwork [data-cell]").first()).toBeVisible();
}

async function openCrew(page: Page, framing: CropFrame, recolor = true) {
  await page.goto("/");
  const image =
    "data:image/jpeg;base64," +
    (await readFile("tests/fixtures/apollo11-crew.jpg")).toString("base64");
  await page.evaluate(
    async ({ image, framing, recolor }) => {
      const load = (file: string) => import("/src/" + file);
      const { analyzeSource } = await load("analysis.ts");
      const { prepareInput } = await load("input.ts");
      const { convertArtwork } = await load("convert.ts");
      const { defaults } = await load("types.ts");
      const { portraitStartingPoint } = await load("features.ts");
      const { default: palette } = await load("palettes.json");
      const { saveProject } = await load("storage.ts");
      const { dotMarks } = await load("dots.ts");
      const { geometry } = await load("processing.ts");
      const { signal } = new AbortController();
      const settings = { ...defaults, ...portraitStartingPoint };
      const analysis = await analyzeSource(image, signal, () => {});
      const project = { settings, image, analysis, palette, framing };
      const { art } = await convertArtwork(
        project,
        await prepareInput(project),
        signal,
      );
      // A real recoloring must survive Cancel, Keep current and Undo.
      const [first] = dotMarks(
        art,
        settings,
        geometry(settings, art.width, art.height),
      );
      const ink = first.color ?? art.assignments[first.cell];
      await saveProject({
        ...project,
        version: 1,
        id: "crew",
        title: "Crew study",
        updated: Date.now(),
        art,
        edits: recolor ? { [first.id]: (ink + 1) % art.palette.length } : {},
      });
    },
    { image, framing, recolor },
  );
  await reopen(page);
  return page.getByRole("dialog", { name: "Find additional faces" });
}

// Compare every position and ink rather than relying on a particular dot count.
function coloredDots(view: Locator) {
  return view
    .locator("[data-cell] circle")
    .evaluateAll((dots) =>
      dots.map((dot) =>
        ["cx", "cy", "r", "fill"].map((key) => dot.getAttribute(key)).join(","),
      ),
    );
}

test("additional faces are optional, undoable, and saved separately from source detections", async ({
  page,
}) => {
  const dialog = await openCrew(page, {
    cx: 0.5,
    cy: 0.5,
    zoom: 0.716,
    allowOutside: true,
  });
  const studio = page.locator(".artwork");
  const original = await coloredDots(studio);
  expect(original.length).toBeGreaterThan(0);
  const find = button(page, "Find additional faces");
  await expect(dialog).toBeHidden();
  await find.click();
  await button(page, "Cancel search").click();
  await expect(dialog).toBeHidden();
  expect(await coloredDots(studio)).toEqual(original);

  const use = button(page, "Use enhanced");
  await find.click();
  await expect(use).toBeEnabled({ timeout: 30000 });
  await expect(dialog).toContainText("2 additional faces found");
  expect(
    await coloredDots(
      dialog.getByRole("img", { name: "Current colored page" }),
    ),
  ).toEqual(original);
  await button(page, "Keep current").click();
  await expect(dialog).toBeHidden();
  expect(await coloredDots(studio)).toEqual(original);

  await find.click();
  await expect(use).toBeEnabled({ timeout: 30000 });
  const enhanced = await coloredDots(
    dialog.getByRole("img", { name: "Enhanced colored page" }),
  );
  expect(enhanced.length).toBeGreaterThan(0);
  expect(enhanced).not.toEqual(original);
  await use.click();
  await expect(dialog).toBeHidden();
  expect(await coloredDots(studio)).toEqual(enhanced);
  await button(page, "Undo edit").click();
  expect(await coloredDots(studio)).toEqual(original);
  await button(page, "Redo edit").click();
  expect(await coloredDots(studio)).toEqual(enhanced);
  await button(page, "Save project").click();
  await expect(page.getByText("Project saved on this device")).toBeVisible();
  const snapshot = await page.evaluate(async () => {
    const load = (file: string) => import("/src/" + file);
    const { getProjects, validateProject } = await load("storage.ts");
    const [saved] = await getProjects();
    return {
      valid: validateProject(saved),
      source: saved.analysis.faces.length,
      selected: saved.portraitFaces?.faces.length,
      edits: saved.edits,
    };
  });
  expect(snapshot).toEqual({ valid: true, source: 1, selected: 3, edits: {} });
  await reopen(page);
  expect(await coloredDots(studio)).toEqual(enhanced);
});

test("Preserve whites is opt-in, reversible, and consistent across face previews, saved artwork and templates", async ({
  page,
}) => {
  const dialog = await openCrew(
    page,
    {
      cx: 0.5,
      cy: 0.5,
      zoom: 0.716,
      allowOutside: true,
    },
    false,
  );
  const whites = page.getByRole("checkbox", {
    name: "Preserve whites",
    exact: true,
  });
  const studio = page.locator(".artwork");
  const save = button(page, "Save project");
  await expect(whites).not.toBeChecked();
  const before = await coloredDots(studio);
  expect(before.length).toBeGreaterThan(0);
  await whites.check();
  await expect(save).toBeEnabled();
  const after = await coloredDots(studio);
  expect(after.length).toBeGreaterThan(0);
  expect(after.length).toBeLessThan(before.length);

  await button(page, "Undo edit").click();
  await expect(whites).not.toBeChecked();
  await expect(save).toBeEnabled();
  expect(await coloredDots(studio)).toEqual(before);
  await button(page, "Redo edit").click();
  await expect(whites).toBeChecked();
  await expect(save).toBeEnabled();
  expect(await coloredDots(studio)).toEqual(after);

  await button(page, "Find additional faces").click();
  await expect(button(page, "Use enhanced")).toBeEnabled({ timeout: 30000 });
  expect(
    await coloredDots(
      dialog.getByRole("img", { name: "Current colored page" }),
    ),
  ).toEqual(after);
  await button(page, "Keep current").click();
  await save.click();
  await expect(page.getByText("Project saved on this device")).toBeVisible();
  const saved = await page.evaluate(async () => {
    const load = (file: string) => import("/src/" + file);
    const { getProjects, validateProject } = await load("storage.ts");
    const [project] = await getProjects();
    return {
      valid: validateProject(project),
      settings: project.settings,
      changes: project.art.whiteMarksV1?.length,
    };
  });
  expect(saved.valid).toBe(true);
  expect(saved.settings).toMatchObject({
    preserveWhites: true,
    priority: "Portrait Simplification",
    width: 8,
    height: 10,
    columns: 36,
    difficulty: "Advanced",
    colors: 12,
  });
  expect(saved.changes).toBeGreaterThan(0);
  await reopen(page);
  await expect(whites).toBeChecked();
  expect(await coloredDots(studio)).toEqual(after);

  const ids = await studio
    .locator("[data-cell]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-cell")),
    );
  await button(page, "Template").click();
  const pending = page.waitForEvent("download");
  await button(page, "SVG").click();
  const svg = await readFile(await (await pending).path(), "utf8");
  expect(
    [...svg.matchAll(/data-cell="(\d+)"/g)].map((match) => match[1]),
  ).toEqual(ids);
  await button(page, "Colored").click();
  await whites.uncheck();
  await expect(save).toBeEnabled();
  expect(await coloredDots(studio)).toEqual(before);
});

test("the verification pass rejects the spacesuit beside the right astronaut", async ({
  page,
}) => {
  const dialog = await openCrew(page, {
    cx: 0.73,
    cy: 0.36,
    zoom: 2.7,
    allowOutside: false,
  });
  const studio = page.locator(".artwork");
  const original = await coloredDots(studio);
  await button(page, "Find additional faces").click();
  await expect(dialog).toContainText("No additional faces found", {
    timeout: 30000,
  });
  await expect(button(page, "Use enhanced")).toHaveCount(0);
  await button(page, "Keep current").click();
  await expect(dialog).toBeHidden();
  expect(await coloredDots(studio)).toEqual(original);
});
