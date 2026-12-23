import { test, expect } from "@playwright/test";
import { studio } from "./helpers";

test("a failed conversion cannot save stale artwork and can be retried", async ({
  page,
}) => {
  await page.goto("/");
  await studio(page);
  const save = page.getByRole("button", { name: "Save project", exact: true });
  await expect(save).toBeEnabled();
  await page
    .getByLabel("Grid resolution", { exact: true })
    .selectOption("custom");
  await expect(save).toBeEnabled();
  await page.evaluate(() => {
    const OriginalWorker = window.Worker;
    window.Worker = class extends OriginalWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        if (String(url).includes("processor.worker")) {
          window.Worker = OriginalWorker;
          throw Error("Injected conversion failure");
        }
        super(url, options);
      }
    };
  });
  await page.getByLabel("Columns", { exact: true }).fill("41");
  await expect(page.getByText("Injected conversion failure")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save current project" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Retry artwork conversion" }).click();
  await expect(save).toBeEnabled();
});

test("failed notebook writes roll back and storage startup can be retried", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args: Parameters<typeof open>) {
      IDBFactory.prototype.open = open;
      throw Error("Injected storage startup failure");
    };
  });
  await page.goto("/");
  await expect(
    page.getByText("Local storage could not be loaded."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry local storage" }).click();
  await page
    .getByRole("button", { name: "Create notebook", exact: true })
    .click();
  const title = page.getByLabel("Notebook title", { exact: true });
  await expect(title).toBeVisible();
  const originalTitle = await title.inputValue();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === "notebooks") {
        IDBObjectStore.prototype.put = put;
        throw Error("Injected notebook write failure");
      }
      return put.call(this, value, key);
    };
  });
  await title.fill("Unsaved change");
  await expect(page.getByText("Injected notebook write failure")).toBeVisible();
  await expect(title).toHaveValue(originalTitle);
});

test("a late notebook import failure leaves no partial backup after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const button = page.getByRole("button", {
    name: "Import project or notebook",
  });
  await expect(button).toBeEnabled();
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === "notebook") {
        IDBObjectStore.prototype.put = put;
        throw Error("Late storage failure");
      }
      return put.call(this, value, key);
    };
  });
  const pending = page.waitForEvent("filechooser");
  await button.click();
  await (
    await pending
  ).setFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        notebook: { title: "Uncommitted import", pages: [] },
      }),
    ),
  });
  await expect(page.getByText("Late storage failure")).toBeVisible();
  await expect(page.getByText("Backup imported")).toHaveCount(0);
  await expect(button).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Little moments in color", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("Uncommitted import")).toHaveCount(0);
});
