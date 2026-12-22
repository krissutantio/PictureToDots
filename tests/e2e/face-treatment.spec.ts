import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { Project } from "../../src/types";
import { step, studio } from "./helpers";

async function twoFaceUpload(page: Page) {
  const source = (await readFile("tests/fixtures/astronaut.png")).toString(
    "base64",
  );
  const composite = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const pair = document.createElement("canvas");
    pair.width = 512;
    pair.height = 288;
    const context = pair.getContext("2d")!;
    context.drawImage(image, 125, 0, 230, 260, 0, 0, 256, 288);
    context.drawImage(image, 125, 0, 230, 260, 256, 0, 256, 288);
    const sideways = document.createElement("canvas");
    sideways.width = pair.height;
    sideways.height = pair.width;
    const rotated = sideways.getContext("2d")!;
    rotated.translate(sideways.width, 0);
    rotated.rotate(Math.PI / 2);
    rotated.drawImage(pair, 0, 0);
    return sideways.toDataURL("image/png").split(",")[1];
  }, source);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "sideways-pair.png",
      mimeType: "image/png",
      buffer: Buffer.from(composite, "base64"),
    });
  return composite;
}

async function saveBackup(page: Page): Promise<Project> {
  await page.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    /Project saved on this device/,
  );
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByTitle("Export project backup").click();
  return JSON.parse(await readFile((await (await download).path())!, "utf8"));
}

async function acceptCrop(page: Page) {
  await page
    .getByRole("button", { name: "Accept crop & create artwork", exact: true })
    .click();
  await page
    .getByLabel("Conversion priority", { exact: true })
    .selectOption("Subject Silhouette");
  await page.getByLabel("Maximum colors", { exact: true }).fill("12");
  await expect(
    page.getByRole("button", {
      name: "Download blank template PDF",
      exact: true,
    }),
  ).toBeEnabled();
}

test("mixed face preview cancels, applies, and persists in source space", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await studio(page);
  const uploaded = await twoFaceUpload(page);
  await expect(page.locator(".detection-status")).toContainText(
    "2 faces detected",
    { timeout: 30000 },
  );
  await page.getByRole("button", { name: "Center / 1×", exact: true }).click();
  await page.getByLabel("Crop editor zoom").fill("0.8");
  const scale = page.getByRole("region", {
    name: "Estimated face width on paper",
    exact: true,
  });
  await expect(scale.getByRole("listitem")).toHaveText([
    /Face 1.*cm.*dot pitches/,
    /Face 2.*cm.*dot pitches/,
  ]);
  await acceptCrop(page);
  await page.getByRole("button", { name: "Colored", exact: true }).click();
  await page.getByRole("button", { name: "Leave blank", exact: true }).click();
  await page.locator(".artwork [data-cell]").first().click();

  const launch = page.getByRole("button", {
    name: "Face treatments",
    exact: true,
  });
  const dialog = page.getByRole("dialog", { name: "Face treatments" });
  const face1 = dialog.getByRole("combobox", {
    name: "Face 1 treatment",
    exact: true,
  });
  const face2 = dialog.getByRole("combobox", {
    name: "Face 2 treatment",
    exact: true,
  });
  const apply = dialog.getByRole("button", { name: "Apply face treatments" });
  const openSaved = page.getByRole("button", { name: "Open", exact: true });
  const artwork = page.locator(".artwork svg");
  const originalSVG = await artwork.innerHTML();

  await launch.click();
  await expect(face1).toHaveValue("Softened");
  await expect(face2).toHaveValue("Softened");
  await face1.selectOption({ label: "Original" });
  await expect(apply).toBeEnabled();
  await expect(
    dialog.getByRole("img", { name: "Preview face treatments" }),
  ).toBeVisible();
  await expect(face2).toHaveValue("Softened");
  expect(await artwork.innerHTML()).toBe(originalSVG);
  await page.screenshot({
    path: testInfo.outputPath("mixed-face-preview.png"),
  });
  await dialog.getByRole("button", { name: "Close face treatments" }).click();
  await expect(dialog).toBeHidden();
  const before = await saveBackup(page);
  expect(before.originalFaceAnchors).toBeUndefined();
  expect(Object.values(before.edits)).toEqual([-1]);

  await openSaved.click();
  await step(page, 2);
  await launch.click();
  await expect(face1).toHaveValue("Softened");
  await face1.selectOption({ label: "Original" });
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(artwork).not.toHaveJSProperty("innerHTML", originalSVG);
  await page.getByRole("button", { name: "Undo edit", exact: true }).click();
  await expect(artwork).toHaveJSProperty("innerHTML", originalSVG);
  await page.getByRole("button", { name: "Redo edit", exact: true }).click();
  await expect(artwork).not.toHaveJSProperty("innerHTML", originalSVG);

  const applied = await saveBackup(page);
  expect(applied.settings).toEqual(before.settings);
  expect(applied.framing).toEqual(before.framing);
  expect(applied.originalFile?.data.split(",")[1]).toBe(uploaded);
  const sourceFaces = applied
    .analysis!.faces.map(({ box }) => box)
    .sort((a, b) => a.y - b.y || a.x - b.x);
  expect(sourceFaces).toHaveLength(2);
  expect(applied.originalFaceAnchors).toEqual([sourceFaces[0]]);
  expect(applied.edits).toEqual({});
  expect(applied.art).not.toEqual(before.art);

  await page.reload();
  await page.getByRole("button", { name: "My Projects", exact: true }).click();
  await openSaved.click();
  await step(page, 2);
  await launch.click();
  await expect(face1).toHaveValue("Original");
  await expect(face2).toHaveValue("Softened");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await step(page, 1);
  await page.getByRole("button", { name: "Rotate 90°", exact: true }).click();
  await page
    .getByRole("button", { name: "Crop & reframe", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Move crop right", exact: true })
    .click();
  await page.getByRole("button", { name: "Apply crop", exact: true }).click();
  const transformed = await saveBackup(page);
  expect(transformed.settings.rotation).toBe(90);
  expect(transformed.framing).not.toEqual(applied.framing);
  expect(transformed.originalFaceAnchors).toEqual(applied.originalFaceAnchors);
  expect(transformed.originalFile).toEqual(applied.originalFile);

  await page
    .locator("input[type=file]")
    .nth(1)
    .setInputFiles({
      name: "face-treatments.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(transformed)),
    });
  await expect(page.getByRole("status")).toContainText("Backup imported");
  await launch.click();
  await expect(face1).toHaveValue("Original");
  await expect(face2).toHaveValue("Softened");
  const overlay = dialog.getByRole("img", {
    name: "Source crop with numbered detected faces",
  });
  const mappedFace1 = overlay.getByText("Face 1", { exact: true });
  const mappedFace2 = overlay.getByText("Face 2", { exact: true });
  expect(Number(await mappedFace1.getAttribute("x"))).toBeGreaterThan(
    Number(await mappedFace2.getAttribute("x")),
  );
  await page.screenshot({
    path: testInfo.outputPath("rotated-face-anchors.png"),
  });
});

test("face treatment editor declines changes when no faces are detected", async ({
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
  await acceptCrop(page);
  await page
    .getByRole("button", { name: "Face treatments", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Face treatments" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("No faces were detected in this photo."),
  ).toBeVisible();
  await expect(dialog.getByRole("combobox")).toHaveCount(0);
  await expect(
    dialog
      .getByRole("button", { name: "Apply face treatments" })
      .and(dialog.locator(":enabled")),
  ).toHaveCount(0);
});
