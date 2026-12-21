import { describe, expect, it } from "vitest";
import { autoShapeFills } from "../src/shape-auto-fill";
import { processShapeDots } from "../src/shape-dots";
import { validateProject } from "../src/storage";
import {
  defaults,
  type Marker,
  type Project,
  type Settings,
} from "../src/types";

const settings: Settings = {
  ...defaults,
  width: 8,
  height: 10,
  shapeDots: true,
  smoothing: 0,
};

function stripedArtwork() {
  const width = 48;
  const height = 26;
  const stripes = [
    [255, 255, 255, 255],
    [219, 255, 225, 255],
    [0, 215, 71, 255],
    [255, 237, 0, 255],
  ];
  const source = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    source.set(stripes[Math.floor((i % width) / 12)], i * 4);
  }
  const swatches = ["#202020", "#dbffe1", "#00d747", "#ffed00"];
  const markers: Marker[] = swatches.map((hex) => ({
    id: hex,
    name: hex,
    hex,
    enabled: true,
  }));
  const art = processShapeDots(source, width, height, settings, markers);
  const byStripe = stripes.map((_, index) =>
    art.regions.find(({ cells }) => cells.includes(index * 12)),
  );
  return { art, byStripe };
}

describe("automatic shape fills", () => {
  it("preserves light chromatic shapes and colored frame regions while leaving white paper", () => {
    const { art, byStripe } = stripedArtwork();
    const [white, mint, green, yellow] = byStripe;
    expect(white?.color).toBe(mint?.color);
    expect(autoShapeFills(art, 4)).toEqual({
      [mint!.id]: mint!.color,
      [green!.id]: green!.color,
      [yellow!.id]: yellow!.color,
    });
  });

  it("shares inks as needed within the selected outline's palette budget", () => {
    const { art, byStripe } = stripedArtwork();
    const [white, mint, green, yellow] = byStripe;
    const outline = art.palette.findIndex(({ hex }) => hex === "#00d747");
    const fills = autoShapeFills(art, 2, outline);
    expect(Object.keys(fills).sort()).toEqual(
      [mint!.id, green!.id, yellow!.id].map(String).sort(),
    );
    expect(fills[white!.id]).toBeUndefined();
    expect(fills[green!.id]).toBe(outline);
    expect(new Set([outline, ...Object.values(fills)]).size).toBe(2);
    expect(autoShapeFills(art, 2, outline)).toEqual(fills);
  });

  it("uses the available color for fill when no contour prints", () => {
    const { art, byStripe } = stripedArtwork();
    const green = byStripe[2]!;
    art.shapeDots!.contours = [];
    art.shapeDots!.interiors = art.shapeDots!.interiors.filter(
      ({ region }) => region === green.id,
    );
    expect(autoShapeFills(art, 1)).toEqual({ [green.id]: green.color });
  });

  it("round-trips measured source tones and accepts older backups without them", () => {
    const { art } = stripedArtwork();
    const project: Project = {
      version: 1,
      id: "shape-backup",
      title: "Shape backup",
      image: "data:image/png;base64,",
      settings,
      palette: {
        name: "Palette",
        paper: "Paper",
        verified: false,
        markers: art.palette,
      },
      art,
      shapeFills: autoShapeFills(art, 4),
      edits: {},
      updated: 0,
    };
    const restored: Project = JSON.parse(JSON.stringify(project));
    expect(validateProject(restored)).toBe(true);
    expect(autoShapeFills(restored.art!, 4)).toEqual(project.shapeFills);

    const region = restored.art!.regions[0];
    for (const malformed of [
      [100, 0],
      [100, null, 0],
      [Infinity, 0, 0],
    ]) {
      region.sourceLab = malformed as number[];
      expect(validateProject(restored)).toBe(false);
    }
    for (const region of restored.art!.regions) delete region.sourceLab;
    expect(validateProject(restored)).toBe(true);
    expect(restored.shapeFills).toEqual(project.shapeFills);
  });
});
