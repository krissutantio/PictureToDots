import { useState } from "react";
import { distance, lab, rgb } from "./color";
import type { Marker, Palette } from "./types";
import "./marker-review.css";

// CIE76 is a useful digital screening measure. It does not establish that
// two physical inks are interchangeable, even with calibrated input colors.
export const nearMatchDeltaE = 5;

export function reviewMarkerColors(markers: Marker[]) {
  const colors = new Map<string, Marker[]>();
  for (const marker of markers) {
    if (!marker.enabled) continue;
    const hex = marker.hex.toLowerCase();
    const group = colors.get(hex);
    if (group) group.push(marker);
    else colors.set(hex, [marker]);
  }
  const groups = Array.from(colors, ([hex, markers]) => ({
    hex,
    markers,
    color: lab(rgb(hex)),
  }));
  const exact = groups.filter((group) => group.markers.length > 1);
  const near = [];
  for (const [i, first] of groups.entries()) {
    for (const second of groups.slice(i + 1)) {
      const deltaE = Math.sqrt(distance(first.color, second.color));
      if (deltaE <= nearMatchDeltaE) near.push({ first, second, deltaE });
    }
  }
  near.sort((a, b) => a.deltaE - b.deltaE);
  return { exact, near };
}

export function checkMarkerColor(hex: string, markers: Marker[]) {
  const target = lab(rgb(hex));
  type Match = { marker: Marker; deltaE: number };
  let enabled: Match | undefined;
  let disabled: Match | undefined;
  for (const marker of markers) {
    const deltaE = Math.sqrt(distance(target, lab(rgb(marker.hex))));
    if (marker.enabled) {
      if (!enabled || deltaE < enabled.deltaE) enabled = { marker, deltaE };
    } else if (!disabled || deltaE < disabled.deltaE) {
      disabled = { marker, deltaE };
    }
  }
  return {
    enabled,
    closerDisabled:
      disabled && (!enabled || disabled.deltaE < enabled.deltaE)
        ? disabled
        : undefined,
  };
}

function ColorGroup({ hex, markers }: { hex: string; markers: Marker[] }) {
  return (
    <span className="marker-review-color">
      <span
        className="marker-review-swatch"
        style={{ background: hex }}
        aria-hidden="true"
      />
      <span>
        {markers.map((marker) => (
          <span className="marker-review-name" key={marker.id}>
            {marker.code && `Marker #${marker.code} — `}
            {marker.name}
          </span>
        ))}
        <small>{hex.toUpperCase()}</small>
      </span>
    </span>
  );
}

export function MarkerReview({ palette }: { palette: Palette }) {
  const [target, setTarget] = useState("#808080");
  const { exact, near } = reviewMarkerColors(palette.markers);
  const { enabled, closerDisabled } = checkMarkerColor(target, palette.markers);
  return (
    <section
      className="card marker-review"
      aria-labelledby="marker-review-title"
    >
      <h2 id="marker-review-title">Color coverage review</h2>
      <p>
        Review similar stored colors among enabled markers before choosing your
        inks. Identical RGB values or small CIELAB distances can indicate
        overlapping digital colors.
      </p>
      <div className="marker-review-groups">
        <details>
          <summary>
            Exact RGB matches <span>{exact.length} groups</span>
          </summary>
          {exact.length ? (
            <ul>
              {exact.map((group) => (
                <li key={group.hex}>
                  <ColorGroup {...group} />
                </li>
              ))}
            </ul>
          ) : (
            <p>No enabled markers have identical stored RGB values.</p>
          )}
        </details>
        <details>
          <summary>
            Near RGB matches <span>{near.length} pairs</span>
          </summary>
          {near.length ? (
            <ul>
              {near.map(({ first, second, deltaE }) => (
                <li
                  key={`${first.hex}-${second.hex}`}
                  className="marker-review-pair"
                >
                  <ColorGroup {...first} />
                  <ColorGroup {...second} />
                  <small>ΔE {deltaE.toFixed(1)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              No distinct enabled RGB colors are within ΔE {nearMatchDeltaE}.
            </p>
          )}
        </details>
        <details>
          <summary>Check a color</summary>
          <label className="marker-review-target">
            Target color
            <input
              type="color"
              value={target}
              onChange={(event) => setTarget(event.target.value)}
            />
            <small>{target.toUpperCase()}</small>
          </label>
          <ul aria-live="polite">
            {enabled ? (
              <li>
                <strong>Closest enabled marker</strong>
                <ColorGroup
                  hex={enabled.marker.hex}
                  markers={[enabled.marker]}
                />
                <small>ΔE {enabled.deltaE.toFixed(1)}</small>
              </li>
            ) : (
              <li>No enabled markers in this collection.</li>
            )}
            {closerDisabled && (
              <li>
                <strong>
                  {enabled
                    ? "Closer disabled marker"
                    : "Closest disabled marker"}
                </strong>
                <ColorGroup
                  hex={closerDisabled.marker.hex}
                  markers={[closerDisabled.marker]}
                />
                <small>ΔE {closerDisabled.deltaE.toFixed(1)}</small>
              </li>
            )}
          </ul>
          <p className="hint">
            Approximate digital comparison of one swatch. Paper and ink can look
            different in practice.
          </p>
        </details>
      </div>
      <p className="hint">
        Near matches use a CIE76 ΔE threshold of {nearMatchDeltaE}, a digital
        screening estimate. Lighting, paper, ink and calibration affect real
        results. Test both markers on your paper to judge the difference.
      </p>
    </section>
  );
}
