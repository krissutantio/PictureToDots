import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { step } from "./helpers";

test("Home chooses a photo directly and exposes page size and all preview views", async ({
  page,
}) => {
  const source = "tests/fixtures/astronaut.png";
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Choose a picture", exact: true })
    .click();
  await (await chooser).setFiles(source);
  await expect(
    page.getByRole("button", { name: "Keep current crop", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Keep current crop", exact: true })
    .click();

  await expect(page.getByLabel("Artwork title", { exact: true })).toHaveValue(
    "astronaut",
  );
  await step(page, 1);
  const size = page.getByLabel("Page size", { exact: true });
  await expect(size).toBeVisible();
  await expect(size).toHaveValue("5 × 7 in");
  await size.selectOption("8 × 10 in");
  await step(page, 2);
  const save = page.getByRole("button", { name: "Save project", exact: true });
  await expect(save).toBeEnabled();

  for (const name of ["Original", "Colored", "Template"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  for (const name of ["Compare", "Importance", "Strategies"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeHidden();
  }
  await page.getByRole("button", { name: "More views", exact: true }).click();
  for (const name of ["Compare", "Importance", "Strategies"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.locator(".paper-wrap")).toHaveCount(2);
  const width = () =>
    page.locator(".preview-area").evaluate((el) => el.clientWidth);
  const originalWidth = await width();
  await page.getByRole("button", { name: "Hide panels" }).click();
  await expect(page.locator(".controls")).toBeHidden();
  await expect(page.locator(".details")).toBeHidden();
  expect(await width()).toBeGreaterThan(originalWidth);
  await page.getByRole("button", { name: "Show panels" }).click();
  expect(await width()).toBe(originalWidth);
  await page.getByRole("button", { name: "Template", exact: true }).click();
  await expect(page.locator(".paper-wrap")).toHaveCount(1);

  await save.click();
  await expect(page.getByRole("status")).toContainText(
    "Project saved on this device",
  );
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page
    .getByRole("button", { name: "Open saved projects", exact: true })
    .click();
  const pending = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  const saved = JSON.parse(
    await readFile((await (await pending).path())!, "utf8"),
  );
  expect(saved.settings).toMatchObject({ width: 8, height: 10 });
  expect(saved.originalFile.data.split(",")[1]).toBe(
    (await readFile(source)).toString("base64"),
  );
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".artwork [data-cell]").first()).toBeVisible();
});

test("Home samples open their matching illustrated pages in the studio", async ({
  page,
}) => {
  await page.goto("/");
  for (const name of ["Flowers", "Animal", "Landscape", "Portrait"]) {
    const load = page.getByRole("button", {
      name: `Load ${name.toLowerCase()} sample`,
      exact: true,
    });
    await expect(load).toBeVisible();
    const source = await load.locator("img").getAttribute("src");
    await load.click();
    await expect(page.getByLabel("Artwork title", { exact: true })).toHaveValue(
      `${name} study`,
    );
    await expect(page.getByAltText("Current source")).toHaveAttribute(
      "src",
      source!,
    );
    await expect(page.locator(".artwork [data-cell]").first()).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Download blank template PDF",
        exact: true,
      }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Home", exact: true }).click();
  }
});

test("page inks can expand to the full artwork palette and recent pages reopen", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Load flowers sample").click();
  const save = button("Save project");
  await expect(save).toBeEnabled();
  const swatches = page.locator(".legend button");
  const artwork = page.locator(".artwork [data-cell] circle");
  const colors = await artwork.evaluateAll(
    (nodes) => new Set(nodes.map((n) => n.getAttribute("fill"))).size,
  );
  expect(colors).toBeGreaterThan(0);
  await expect(swatches).toHaveCount(colors);
  await button("All 60 inks").click();
  await expect(swatches).toHaveCount(60);
  await button("On page").click();
  await expect(swatches).toHaveCount(colors);
  await save.click();
  await expect(page.getByRole("status")).toContainText("Project saved");
  await button("Home").click();
  await page
    .locator(".recent-pages button")
    .filter({ hasText: "Flowers study" })
    .click();
  await expect(page.getByLabel("Artwork title")).toHaveValue("Flowers study");
  await expect(swatches).toHaveCount(colors);
});
