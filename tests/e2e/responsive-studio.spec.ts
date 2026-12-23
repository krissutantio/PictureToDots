import { expect, test } from "@playwright/test";

for (const [label, viewport] of [
  ["tablet portrait", { width: 820, height: 1180 }],
  ["phone landscape", { width: 844, height: 390 }],
] as const) {
  test(`${label} studio keeps the proof reachable while editing a photo`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const choose = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Choose a picture", exact: true })
      .click();
    await (await choose).setFiles("tests/fixtures/astronaut.png");
    const crop = page.getByRole("dialog");
    await expect(crop).toBeVisible();
    await crop
      .getByRole("button", { name: "Center / 1×", exact: true })
      .click();
    await crop
      .getByRole("button", { name: "Move crop right", exact: true })
      .click();
    await crop
      .getByRole("button", {
        name: "Accept crop & create artwork",
        exact: true,
      })
      .click();
    await expect(crop).toBeHidden();

    const tabs = page.locator(".mobile-workspace-tabs");
    const paper = page.locator(".paper").first();
    const mark = page.locator(".artwork [data-cell]").first();
    await expect(paper).toBeVisible();
    await expect(mark).toBeVisible();
    await tabs.getByRole("button", { name: "Picture", exact: true }).click();
    await expect(page.getByLabel("Page size", { exact: true })).toBeVisible();
    await page
      .getByLabel("Page size", { exact: true })
      .selectOption("8 × 10 in");
    await expect(paper).toBeVisible();

    await tabs.getByRole("button", { name: "Style", exact: true }).click();
    await expect(
      page.getByLabel("Conversion priority", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("slider", { name: "Resize controls", exact: true }),
    ).toBeHidden();
    await expect(paper).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("style-sheet.png") });
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(mark).toBeVisible();
    await expect(
      page.getByLabel("Conversion priority", { exact: true }),
    ).toBeHidden();

    await tabs.getByRole("button", { name: "Export", exact: true }).click();
    await expect(
      page.getByRole("button", {
        name: "Download blank template PDF",
        exact: true,
      }),
    ).toBeEnabled();
    await expect(paper).toBeVisible();
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(mark).toBeVisible();
    await expect
      .poll(async () =>
        paper.evaluate((node) => {
          const bounds = node.getBoundingClientRect();
          return (
            bounds.top >= 0 &&
            bounds.bottom <= innerHeight + 1 &&
            bounds.left >= 0 &&
            bounds.right <= innerWidth + 1
          );
        }),
      )
      .toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);

    await page.getByRole("button", { name: "Menu", exact: true }).click();
    for (const name of [
      "My Projects",
      "Marker Sets",
      "Notebook Builder",
      "Manufacturing Guide",
    ]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeVisible();
    }
    await page
      .getByRole("button", { name: "My Projects", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Save current project", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(mark).toBeVisible();
  });
}

test.describe("touch phone", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("drag and keyboard resize, edit tools and template download keep the page reachable", async ({
    page,
  }) => {
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Load flowers sample").tap();
    await expect(page.locator(".artwork [data-cell]").first()).toBeVisible();
    await button("Style").tap();
    const handle = page.getByRole("slider", { name: "Resize controls" });
    const getSize = async () =>
      Number(await handle.getAttribute("aria-valuenow"));
    const start = await getSize();
    const box = await handle.boundingBox();
    await page.mouse.move(box!.x + 25, box!.y + 20);
    await page.mouse.down();
    await page.mouse.move(box!.x + 25, box!.y - 40, { steps: 5 });
    await page.mouse.up();
    expect(await getSize()).toBeGreaterThan(start);
    await handle.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "24");
    await page
      .getByLabel("Conversion priority", { exact: true })
      .selectOption("Portrait Simplification");
    await handle.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "68");
    await expect(page.locator(".paper")).toBeInViewport({ ratio: 0.99 });
    await button("Colors").tap();
    await expect(page.locator(".marker-summary")).toBeVisible();
    await button("Edit").tap();
    await expect(button("Inspect")).toBeVisible();
    await button("Export").tap();
    await expect(
      page.getByText("Print details", { exact: true }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await button("Download blank template PDF").tap();
    expect((await download).suggestedFilename()).toMatch(/-template\.pdf$/);
    await button("Preview").tap();
    await button("More views").tap();
    await expect(button("Compare")).toBeVisible();
    await button("Home").tap();
    await expect(button("Choose a picture")).toBeVisible();
  });
  test("small phone keeps a whole page above the sheet", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    await page.getByRole("button", { name: "Load animal sample" }).tap();
    await page.getByRole("button", { name: "Style", exact: true }).tap();
    await expect(page.locator(".artwork [data-cell]").first()).toBeVisible();
    await expect
      .poll(() =>
        page.locator(".paper").evaluate((el) => {
          const bounds = el.getBoundingClientRect(),
            stage = el.closest(".canvas-stage")!.getBoundingClientRect();
          return (
            bounds.bottom <= stage.bottom + 1 &&
            bounds.top >= stage.top - 1 &&
            document.documentElement.scrollWidth <= innerWidth + 1
          );
        }),
      )
      .toBe(true);
  });
});
