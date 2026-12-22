import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument, PDFPage } from "pdf-lib";
import JSZip from "jszip";
import palette from "../src/palettes.json";
import { artworkPDF, notebookZIP } from "../src/export";
import { processPixels } from "../src/processing";
import { defaults, type Notebook, type Project } from "../src/types";
import * as render from "../src/render";

function testProject(): Project {
  const settings = { ...defaults, bleed: 0.125, mode: "lines" as const };
  const data = new Uint8ClampedArray(12 * 16 * 4).fill(255);
  return {
    version: 1,
    id: "test",
    updated: 0,
    title: "Test page",
    settings,
    palette,
    edits: {},
    image: "data:image/png;base64,private-image",
    originalFile: {
      name: "private-original.jpeg",
      type: "image/jpeg",
      data: "data:image/jpeg;base64,private-original",
    },
    art: processPixels(data, 12, 16, settings, palette.markers),
  };
}

afterEach(() => vi.restoreAllMocks());

describe("manufacturing exports", () => {
  it("draws crop marks outside all four corners of the trim box", async () => {
    const drawLine = vi.spyOn(PDFPage.prototype, "drawLine");
    const pdf = await PDFDocument.load(await artworkPDF([testProject()]));
    const page = pdf.getPage(0);
    expect(page.getTrimBox()).toEqual({ x: 9, y: 9, width: 360, height: 504 });
    expect(page.getBleedBox()).toEqual({ x: 0, y: 0, width: 378, height: 522 });
    const lines = drawLine.mock.calls.map(([{ start, end }]) => [start, end]);
    expect(lines).toHaveLength(8);
    for (const [x, y, dx, dy] of [
      [9, 9, -1, -1],
      [369, 9, 1, -1],
      [9, 513, -1, 1],
      [369, 513, 1, 1],
    ]) {
      expect(lines).toContainEqual([
        { x: x + dx * 7.2, y },
        { x: x + dx * 1.8, y },
      ]);
      expect(lines).toContainEqual([
        { x, y: y + dy * 7.2 },
        { x, y: y + dy * 1.8 },
      ]);
    }
  });

  it("contains only supplier files and excludes source photo backups", async () => {
    const project = testProject();
    const notebook: Notebook = {
      title: "Supplier proof",
      pages: [project],
      numbering: true,
      protective: "removable",
      paperGsm: 140,
      boardMm: 2,
      quantity: 1,
      paperCost: 0.1,
      coverCost: 0.5,
      boardCost: 0.5,
      plasticCost: 0.4,
      bindingCost: 0.5,
      laborCost: 1,
    };
    const download = vi.spyOn(render, "download").mockImplementation(() => {});
    await notebookZIP(notebook);
    expect(download).toHaveBeenCalledTimes(1);
    const [file, name] = download.mock.calls[0];
    expect(name).toBe("Supplier proof.zip");
    const zip = await JSZip.loadAsync(await (file as Blob).arrayBuffer());
    expect(Object.keys(zip.files).sort()).toEqual([
      "back_cover_spec.pdf",
      "bill_of_materials.csv",
      "color_key.pdf",
      "colored_preview.pdf",
      "front_cover.pdf",
      "interior_print_ready.pdf",
      "manufacturing_guide.pdf",
      "marker_swatch_calibration.pdf",
      "protective_sheet_template.pdf",
    ]);
    expect(project.originalFile?.name).toBe("private-original.jpeg");
  });
});
