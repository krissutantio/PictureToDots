import { it, expect } from "vitest";
import { colorSource, editedPalette, inkCounts } from "../src/markerUsage";
import chart from "../src/palettes.json";
import type { Palette } from "../src/types";
const markers = chart.markers.slice(0, 2);
const palette: Palette = {
  name: "Desk",
  paper: "Linen",
  markers,
  verified: false,
  calibration: {
    captures: [
      {
        markerIds: markers.map((m) => m.id),
        sheet: 1,
        paper: "Linen",
        lighting: "Daylight",
        conditions: "Dry",
      },
    ],
  },
};
it("counts actual marks by palette index, omitting blank paper", () => {
  expect([...inkCounts([0, 2, -1, 2, 2, 0])]).toEqual([
    [0, 2],
    [2, 3],
  ]);
});
it("keeps capture provenance for metadata edits and removes it for manually replaced colors only", () => {
  const next = editedPalette(palette, {
    ...palette,
    markers: [
      { ...markers[0], name: "My red" },
      { ...markers[1], hex: "#123456" },
    ],
  });
  expect(colorSource(next.markers[0], next)).toBe("Recorded on Linen");
  expect(colorSource(next.markers[1], next)).toBe("Custom color");
  expect(next.calibration?.captures[0].markerIds).toEqual([markers[0].id]);
  expect(palette.calibration?.captures[0].markerIds).toHaveLength(2);
  expect(colorSource(markers[0], chart)).toBe("Retailer chart estimate");
  expect(editedPalette(chart, palette)).toBe(palette);
});
