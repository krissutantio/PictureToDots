import { describe, expect, it } from "vitest";
import { portraitPreset, portraitStartingPoint } from "../src/features";
import { portraitPriority } from "../src/portrait";
import { defaults, difficulty } from "../src/types";

describe("portrait starting point", () => {
  it("selects the documented paper, grid, conversion priority and difficulty", () => {
    expect(portraitStartingPoint).toEqual({
      width: 8,
      height: 10,
      columns: 36,
      priority: portraitPriority,
      difficulty: "Advanced",
      ...difficulty.Advanced,
    });
    const current = { ...defaults, diameter: 4, minDot: 3, labels: false };
    expect({ ...current, ...portraitStartingPoint }).toMatchObject({
      diameter: 4,
      minDot: 3,
      labels: false,
      colors: 12,
    });
  });

  it("keeps the existing feature preservation preset available", () => {
    expect(portraitPreset).toEqual({
      priority: "Feature Preservation",
      featureStrength: 90,
      backgroundSimplification: 75,
      edgeEmphasis: 65,
      localContrast: 65,
      textureRemoval: 80,
      facialDetail: "High",
      minFeatureSize: 1.2,
      preserveHair: true,
      subjectKind: "Portrait",
    });
  });
});
