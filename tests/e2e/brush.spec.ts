import { expect, test, type Page } from "@playwright/test";
import { moreView, studio } from "./helpers";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const canvas = (page: Page) =>
  page.getByRole("img", { name: "Importance map; drag to paint priority" });

test("portrait brush sizes, selective whole-stroke erase, comparison and saved strokes", async ({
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
  await button(page, "Center / 1×").click();
  await button(page, "Accept crop & create artwork").click();
  await button(page, "Portrait Simplification · 8 × 10 in").click();
  await expect(button(page, "Save project")).toBeEnabled();
  await moreView(page, "Importance");

  const size = page.getByLabel("Importance brush size");
  const map = canvas(page);
  const strokes = map.locator("[data-brush-stroke]");
  const undo = button(page, "Undo brush stroke");
  const redo = button(page, "Redo brush stroke");
  const compare = button(page, "Compare artwork");
  await expect(undo).toBeDisabled();
  await expect(size).toHaveValue("0.035");
  await button(page, "Broad").click();
  await expect(size).toHaveValue("0.08");
  await button(page, "Fine").click();
  await expect(size).toHaveValue("0.015");
  await map.click();
  await expect(strokes).toHaveCount(1);
  await button(page, "Medium").click();
  await expect(size).toHaveValue("0.035");
  await button(page, "Simplify").click();
  await map.scrollIntoViewIfNeeded();
  const rect = (await map.boundingBox())!;
  const y = rect.y + rect.height * 0.28;
  await page.mouse.move(rect.x + rect.width * 0.25, y);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.75, y, { steps: 8 });
  await page.mouse.up();
  await expect(strokes).toHaveCount(2);
  await button(page, "Erase").click();
  await map.click({ position: { x: rect.width * 0.5, y: rect.height * 0.28 } });
  await expect(strokes).toHaveCount(1);
  await undo.click();
  await expect(strokes).toHaveCount(2);
  await redo.click();
  await expect(strokes).toHaveCount(1);

  await compare.click();
  const dialog = page.getByRole("dialog", { name: "Brush comparison" });
  await expect(dialog).toBeVisible();
  for (const name of ["Before colored page", "After colored page"]) {
    await expect(
      dialog.getByRole("img", { name }).locator("[data-cell]").first(),
    ).toBeAttached({ timeout: 15000 });
  }
  const boxes = () =>
    dialog
      .locator('[role="img"] > svg')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("viewBox")));
  const whole = await boxes();
  expect(whole).toHaveLength(2);
  expect(whole[0]).toEqual(whole[1]);
  await button(page, "Last stroke detail").click();
  const detail = await boxes();
  expect(detail).toHaveLength(2);
  expect(detail[0]).toEqual(detail[1]);
  expect(detail[0]).not.toEqual(whole[0]);
  await button(page, "Whole page").click();
  expect(await boxes()).toEqual(whole);
  await button(page, "Close comparison").click();
  await expect(dialog).toBeHidden();
  await expect(strokes).toHaveCount(1);
  await button(page, "Save project").click();
  await expect(page.getByText("Project saved on this device")).toBeVisible();
  const saved = await page.evaluate(async () => {
    const load = (file: string) => import("/src/" + file);
    const { getProjects } = await load("storage.ts");
    const [project] = await getProjects();
    return project.importanceStrokes;
  });
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ radius: 0.015, value: 1 });
  expect(saved[0].points[0].x).toBeCloseTo(0.5, 1);
  expect(saved[0].points[0].y).toBeCloseTo(0.5, 1);
  await page.reload();
  await button(page, "My Projects").click();
  await button(page, "Open").click();
  await moreView(page, "Importance");
  await expect(strokes).toHaveCount(1);
});

test.describe("touch brush", () => {
  test.use({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  test("a single touch commits one stroke and a new tap discards brush redo", async ({
    page,
  }) => {
    await page.goto("/");
    await button(page, "Create").tap();
    await page
      .locator(".mobile-workspace-tabs")
      .getByRole("button", { name: "Style", exact: true })
      .tap();
    await button(page, "Portrait Simplification · 8 × 10 in").tap();
    await button(page, "Preserve or simplify details").tap();
    await button(page, "Fine").tap();
    const map = canvas(page),
      strokes = map.locator("[data-brush-stroke]");
    await map.tap();
    await expect(strokes).toHaveCount(1);
    await button(page, "Undo brush stroke").tap();
    await expect(strokes).toHaveCount(0);
    await expect(button(page, "Redo brush stroke")).toBeEnabled();
    await map.tap();
    await expect(strokes).toHaveCount(1);
    await expect(button(page, "Redo brush stroke")).toBeDisabled();
    const compare = button(page, "Compare artwork");
    await expect(compare).toBeInViewport();
    await compare.tap();
    await expect(
      page.getByRole("img", { name: "Before colored page" }),
    ).toBeVisible({ timeout: 15000 });
    await button(page, "Close comparison").tap();
    await button(page, "Clear importance edits").tap();
    await expect(strokes).toHaveCount(0);
    await button(page, "Undo brush stroke").tap();
    await expect(strokes).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
  });
});
