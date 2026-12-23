import { moreView } from "./helpers";
import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("a missed portrait recovers only in the accepted crop and only for Portrait Simplification", async ({
  page,
}) => {
  await page.route("**/crop-test", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("/crop-test");
  const image = `data:image/jpeg;base64,${(await readFile("tests/fixtures/situation-room.jpg")).toString("base64")}`;
  const result = await page.evaluate(async (image) => {
    const load = (file: string) => import("/src/" + file);
    const { analyzeSource } = await load("analysis.ts");
    const { prepareInput } = await load("input.ts");
    const { convertArtwork } = await load("convert.ts");
    const { defaults } = await load("types.ts");
    const { portraitStartingPoint } = await load("features.ts");
    const { default: palette } = await load("palettes.json");
    const { signal } = new AbortController();
    const analysis = await analyzeSource(image, signal, () => {});
    const original = JSON.stringify(analysis);
    const settings = { ...defaults, ...portraitStartingPoint };
    const framing = { cx: 0.3, cy: 0.42, zoom: 4.4, allowOutside: false };
    const project = { image, analysis, palette, framing, settings };
    const maximum = "Maximum Recognizability";
    const normal = await convertArtwork(
      { ...project, settings: { ...settings, priority: maximum } },
      await prepareInput(project),
      signal,
    );
    const controller = new AbortController();
    const stale = convertArtwork(
      project,
      await prepareInput(project),
      controller.signal,
    );
    controller.abort();
    const canceled = await stale.then(
      () => false,
      (error) => error.name === "AbortError",
    );
    const { art, comparisons } = await convertArtwork(
      project,
      await prepareInput(project),
      signal,
      true,
    );
    // Move to the blank wall. An image-only cache would reuse the old face.
    const wall = {
      ...project,
      framing: { ...framing, cx: 0.13, cy: 0.14, zoom: 7 },
    };
    const blank = await convertArtwork(wall, await prepareInput(wall), signal);
    return {
      canceled,
      originalFaces: analysis.faces.length,
      sourceUnchanged: JSON.stringify(analysis) === original,
      recoveredFaces: art.diagnostics.metrics.faceSamples,
      hasEvidence: art.dotField.portraitV3?.evidence.some((v: number) => v > 0),
      unchangedMaximum:
        JSON.stringify(comparisons[maximum]) === JSON.stringify(normal.art),
      samePortrait:
        JSON.stringify(comparisons[settings.priority]) === JSON.stringify(art),
      wallFaces: blank.art.diagnostics.metrics.faceSamples,
    };
  }, image);
  expect(result).toEqual({
    canceled: true,
    originalFaces: 0,
    sourceUnchanged: true,
    recoveredFaces: 1,
    hasEvidence: true,
    unchangedMaximum: true,
    samePortrait: true,
    wallFaces: 0,
  });
});

test("an older crew crop keeps its saved art until recovery is applied, with undo and redo", async ({
  page,
}) => {
  await page.goto("/");
  const image =
    "data:image/jpeg;base64," +
    (await readFile("tests/fixtures/apollo11-crew.jpg")).toString("base64");
  const originalCount = await page.evaluate(async (image) => {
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
    const framing = { cx: 0.73, cy: 0.36, zoom: 2.7, allowOutside: false };
    const project = { settings, image, analysis, palette, framing };
    // Reproduce an older conversion with the same pixels and source landmarks.
    const { art } = await convertArtwork(
      { ...project, framing: undefined },
      await prepareInput(project),
      signal,
    );
    const count = dotMarks(
      art,
      settings,
      geometry(settings, art.width, art.height),
    ).length;
    await saveProject({
      ...project,
      version: 1,
      title: "Saved crew",
      updated: Date.now(),
      id: "crew",
      art,
      edits: {},
    });
    return count;
  }, image);
  await page.reload();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("My Projects").click();
  await button("Open").click();
  const marks = page.locator(".artwork [data-cell]");
  await expect(marks).toHaveCount(originalCount);
  await moreView(page, "Strategies");
  await button("Use updated portrait").click();
  await expect(marks.first()).toBeVisible();
  const updatedCount = await marks.count();
  expect(updatedCount).not.toBe(originalCount);
  await button("Undo edit").click();
  await expect(marks).toHaveCount(originalCount);
  await button("Redo edit").click();
  await expect(marks).toHaveCount(updatedCount);
});
