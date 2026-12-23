import type { Palette, Marker } from "./types";
import chart from "./palettes.json";

const chartValues = new Map(
  chart.markers.map((m) => [m.id, m.hex.toLowerCase()]),
);
export function colorSource(marker: Marker, palette: Palette) {
  const capture = palette.calibration?.captures.find((c) =>
    c.markerIds.includes(marker.id),
  );
  if (capture) return "Recorded on " + (capture.paper || "unspecified paper");
  return chartValues.get(marker.id) === marker.hex.toLowerCase()
    ? "Retailer chart estimate"
    : "Custom color";
}

// A manual RGB replacement no longer represents the previously captured ink.
export function editedPalette(previous: Palette, next: Palette): Palette {
  if (previous.calibration !== next.calibration) return next;
  const values = new Map(
    previous.markers.map((m) => [m.id, m.hex.toLowerCase()]),
  );
  const changed = new Set(
    next.markers
      .filter((m) => values.get(m.id) !== m.hex.toLowerCase())
      .map((m) => m.id),
  );
  if (!changed.size) return next;
  const captures = next.calibration?.captures
    .map((c) => ({
      ...c,
      markerIds: c.markerIds.filter((id) => !changed.has(id)),
    }))
    .filter((c) => c.markerIds.length);
  return {
    ...next,
    verified: false,
    ...(captures ? { calibration: { captures } } : {}),
  };
}
export function inkCounts(indices: number[]) {
  const counts = new Map<number, number>();
  for (const index of indices)
    if (index >= 0) counts.set(index, (counts.get(index) ?? 0) + 1);
  return counts;
}
