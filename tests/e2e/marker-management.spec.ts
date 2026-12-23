import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Palette } from "../../src/types";

async function exportPalette(page: Page): Promise<Palette> {
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export palette", exact: true })
    .click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

for (const [label, viewport] of [
  ["desktop", { width: 1440, height: 1000 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`${label} marker search and status filters edit the correct physical marker and persist`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    if (viewport.width <= 900)
      await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page
      .getByRole("button", { name: "Marker Sets", exact: true })
      .click();
    const search = page.getByLabel("Search markers", { exact: true });
    const status = page.getByLabel("Marker status", { exact: true });
    const count = (value: number) =>
      page.getByText(`Showing ${value} of 60 markers`, { exact: true });
    await expect(count(60)).toBeVisible();
    const original = await exportPalette(page);
    const index = original.markers.findIndex((marker) => marker.code === "61");
    expect(index).toBeGreaterThan(0);
    const target = original.markers[index];
    const exactColor = original.markers[0].hex;

    await search.fill("Maui 61");
    await expect(count(1)).toBeVisible();
    await expect(
      page.getByLabel(`Marker ${index + 1} name`, { exact: true }),
    ).toHaveValue(target.name);
    await expect(page.getByLabel("Marker 1 name", { exact: true })).toHaveCount(
      0,
    );
    await page
      .getByLabel(`Swatch ${target.name}`, { exact: true })
      .fill(exactColor);
    await expect(search).toHaveValue("Maui 61");

    const review = page.getByRole("region", { name: "Color coverage review" });
    await expect(review).toBeVisible();
    await expect(
      review.getByText("Near RGB matches", { exact: false }),
    ).toBeVisible();
    const exactReview = review.locator("details").filter({
      has: page.getByText("Exact RGB matches", { exact: false }),
    });
    await exactReview.locator("summary").click();
    await expect(
      exactReview.getByText("Marker #61", { exact: false }),
    ).toBeVisible();
    const withMatch = await exportPalette(page);
    expect(withMatch.markers).toEqual(
      original.markers.map((marker, i) =>
        i === index ? { ...marker, hex: exactColor } : marker,
      ),
    );
    expect(await exportPalette(page)).toEqual(withMatch);

    await page.getByLabel(`Enable ${target.name}`, { exact: true }).uncheck();
    await expect(
      exactReview.getByText("Marker #61", { exact: false }),
    ).toHaveCount(0);
    await status.selectOption("enabled");
    await expect(count(0)).toBeVisible();
    await status.selectOption("disabled");
    await expect(count(1)).toBeVisible();
    const code = page.getByLabel(`Marker ${index + 1} manufacturer code`, {
      exact: true,
    });
    await code.fill("MY-61");
    await page
      .getByLabel(`Marker ${index + 1} name`, { exact: true })
      .fill("Desk blue");
    await search.fill("Desk blue");
    await expect(count(1)).toBeVisible();
    await expect(code).toHaveValue("MY-61");
    await expect(
      page.getByLabel("Enable Desk blue", { exact: true }),
    ).not.toBeChecked();

    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await expect(search).toHaveValue("");
    await expect(status).toHaveValue("all");
    await expect(count(60)).toBeVisible();
    const edited = await exportPalette(page);
    expect(edited.markers).toEqual(
      original.markers.map((marker, i) =>
        i === index
          ? {
              ...marker,
              hex: exactColor,
              code: "MY-61",
              name: "Desk blue",
              enabled: false,
            }
          : marker,
      ),
    );
    expect(edited.verified).toBe(original.verified);
    expect(edited.paper).toBe(original.paper);

    await page.reload();
    if (viewport.width <= 900)
      await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page
      .getByRole("button", { name: "Marker Sets", exact: true })
      .click();
    await search.fill("MY-61");
    await expect(count(1)).toBeVisible();
    await expect(
      page.getByLabel(`Marker ${index + 1} name`, { exact: true }),
    ).toHaveValue("Desk blue");
    expect(await exportPalette(page)).toEqual(edited);
  });
}

test("saved marker sets remain independent of active edits and can be restored or deleted explicitly", async ({
  page,
}) => {
  await page.goto("/");
  const markerSets = page.getByRole("button", {
    name: "Marker Sets",
    exact: true,
  });
  await markerSets.click();
  const original = await exportPalette(page);
  const copyName = page.getByLabel("Saved set name", { exact: true });
  const saveCopy = page.getByRole("button", { name: "Save copy", exact: true });
  const savedSets = page.getByLabel("Saved marker sets", { exact: true });
  await copyName.fill("My physical set");
  await saveCopy.click();
  await expect(
    page.getByText("Copy saved on this device.", { exact: true }),
  ).toBeVisible();
  await expect(savedSets).toHaveValue("My physical set");

  await copyName.fill("My physical set");
  await saveCopy.click();
  await expect(
    page.getByText("That name is already in use. Choose another name.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(await exportPalette(page)).toEqual(original);

  await page.getByLabel("Marker 1 name", { exact: true }).fill("Active red");
  const changed = await exportPalette(page);
  expect(changed.markers[0].name).toBe("Active red");
  await page.reload();
  await markerSets.click();
  await expect(page.getByLabel("Marker 1 name", { exact: true })).toHaveValue(
    "Active red",
  );
  await savedSets.selectOption("My physical set");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Use set", exact: true }).click();
  await expect(
    page.getByText("Applied to the open page.", { exact: true }),
  ).toBeVisible();
  expect(await exportPalette(page)).toEqual({
    ...original,
    name: "My physical set",
  });

  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Delete saved set", exact: true })
    .click();
  await expect(
    page.getByText("Saved copy deleted. Your active colors are unchanged.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(savedSets).toHaveCount(0);
  expect(await exportPalette(page)).toEqual({
    ...original,
    name: "My physical set",
  });
  await page.reload();
  await markerSets.click();
  await expect(savedSets).toHaveCount(0);
  await expect(
    page.getByLabel("Your collection name", { exact: true }),
  ).toHaveValue("My physical set");
});
