import { describe, expect, it } from "vitest";
import { shapeMaskDefaults } from "../src/shape-mask";
import { validateProject } from "../src/storage";
import { defaults, type Marker, type Project } from "../src/types";

const marker: Marker = {
  id: "brown",
  name: "Brown",
  hex: "#352818",
  enabled: true,
};

function project(): Project {
  return {
    version: 1,
    id: "mask-backup",
    title: "Mask backup",
    image: "data:image/png;base64,",
    settings: { ...defaults },
    palette: {
      name: "Palette",
      paper: "Paper",
      verified: false,
      markers: [marker],
    },
    art: {
      mode: "dots",
      width: 2,
      height: 2,
      assignments: [0, -1, -1, 0],
      palette: [marker],
      regions: [],
    },
    edits: {},
    updated: 0,
  };
}

describe("shape mask backup compatibility", () => {
  it("accepts pre-mask backups and round-trips both current layouts", () => {
    const legacy = project();
    expect(validateProject(legacy)).toBe(true);
    const regular = project();
    regular.settings.shapeMask = { ...shapeMaskDefaults };
    regular.art!.shapeMaskVersion = 1;
    expect(validateProject(JSON.parse(JSON.stringify(regular)))).toBe(true);

    const adaptive = structuredClone(regular);
    adaptive.settings.shapeMask!.adaptive = 1;
    adaptive.settings.dotLayout = "adaptive";
    adaptive.settings.dotLayoutVersion = 3;
    adaptive.art!.dotField = {
      width: 2,
      height: 2,
      assignments: [0, -1, -1, 0],
      shapeMaskV1: [1, 0, 0, 1],
    };
    expect(validateProject(JSON.parse(JSON.stringify(adaptive)))).toBe(true);
    adaptive.art!.dotField.shapeMaskV1![1] = 1;
    expect(validateProject(adaptive)).toBe(false);

    const subjectAware = structuredClone(regular);
    subjectAware.settings.shapeMask!.mode = "dither";
    subjectAware.settings.shapeMask!.subjectAwareV1 = 1;
    subjectAware.settings.backgroundDotReduction = 82;
    expect(validateProject(JSON.parse(JSON.stringify(subjectAware)))).toBe(
      true,
    );
  });

  it("rejects malformed settings, contradictory workflows, and unversioned art", () => {
    const draft = { ...project(), art: undefined };
    for (const patch of [
      { version: 2 },
      { mode: "lines" },
      { threshold: 1.2 },
      { contrast: 0 },
      { local: -0.1 },
      { coverage: 1.1 },
      { minSpeck: 1.5 },
      { adaptive: 2 },
      { subjectAwareV1: 1 },
      { mode: "dither", subjectAwareV1: 2 },
    ]) {
      expect(
        validateProject({
          ...draft,
          settings: {
            ...draft.settings,
            shapeMask: { ...shapeMaskDefaults, ...patch },
          },
        }),
      ).toBe(false);
    }
    expect(
      validateProject({
        ...draft,
        settings: {
          ...draft.settings,
          shapeMask: shapeMaskDefaults,
          shapeDots: true,
        },
      }),
    ).toBe(false);
    const ordinary = project();
    ordinary.settings.shapeMask = shapeMaskDefaults;
    expect(validateProject(ordinary)).toBe(false);
    ordinary.settings.mode = "lines";
    ordinary.art!.mode = "lines";
    expect(validateProject(ordinary)).toBe(true);
  });
});
