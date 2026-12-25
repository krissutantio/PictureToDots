import { describe, expect, it } from "vitest";
import { maxAttempts } from "../src/free-dots";
import { dotMarks } from "../src/dots";
import { geometry } from "../src/processing";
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
    id: "white-backup",
    title: "White backup",
    image: "data:image/png;base64,",
    settings: {
      ...defaults,
      priority: "Portrait Simplification",
      preserveWhites: true,
    },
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
      assignments: [0, 0, 0, 0],
      dotField: { width: 8, height: 8, assignments: Array(64).fill(0) },
      palette: [marker],
      regions: [],
    },
    edits: {},
    updated: 0,
  };
}

describe("preserved white project data", () => {
  it("accepts portrait ridge IDs and rejects invalid ink, ID and duplicate overrides", () => {
    const p = project(),
      a = p.art!,
      id = a.assignments.length + maxAttempts + 12;
    a.whiteMarksV1 = [
      [id, -1],
      [6, 0],
    ];
    expect(validateProject(structuredClone(p))).toBe(true);
    for (const invalid of [
      [[id, 1]],
      [[id, -2]],
      [[3, 0]],
      [[id + 64, 0]],
      [
        [id, 0],
        [id, -1],
      ],
      [[id]],
      null,
    ]) {
      expect(
        validateProject({ ...p, art: { ...a, whiteMarksV1: invalid } }),
      ).toBe(false);
    }
    expect(
      validateProject({
        ...p,
        settings: { ...p.settings, preserveWhites: "true" },
      }),
    ).toBe(false);
  });
  it("keeps hand-colored dots visible and invalidates cached white overrides", () => {
    const p = project(),
      a = p.art!,
      s = p.settings,
      g = geometry(s, a.width, a.height);
    const raw = dotMarks(a, { ...s, preserveWhites: false }, g);
    const id = raw[0].id;
    a.whiteMarksV1 = [[id, -1]];
    expect(dotMarks(a, s, g, p)).toEqual(raw.slice(1));
    p.edits[id] = 0;
    expect(dotMarks(a, s, g, p)).toEqual(raw);
    delete p.edits[id];
    expect(dotMarks(a, s, g, p)).toEqual(raw.slice(1));
    expect(dotMarks(a, { ...s, preserveWhites: false }, g, p)).toEqual(raw);
  });
});
