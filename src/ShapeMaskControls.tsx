import { shapeMaskDefaults } from "./shape-mask";
import type { ShapeMaskSettings } from "./types";

export function ShapeMaskControls({
  mask,
  backgroundDotReduction,
  shapeFirst,
  referenceAvailable,
  onChange,
  onBackgroundDotReduction,
  onEditImportance,
}: {
  mask?: ShapeMaskSettings;
  backgroundDotReduction: number;
  shapeFirst: boolean;
  referenceAvailable: boolean;
  onChange: (mask?: ShapeMaskSettings) => void;
  onBackgroundDotReduction: (amount: number) => void;
  onEditImportance: () => void;
}) {
  function range(
    label: string,
    key: "threshold" | "local" | "contrast" | "coverage" | "minSpeck",
    min: number,
    max: number,
    step: number,
    suffix = "",
    scale = 1,
  ) {
    if (!mask) return null;
    const value = Math.round(mask[key] * scale * 100) / 100;
    return (
      <label className="range-label">
        {label}
        <span>
          {value}
          {suffix}
        </span>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) =>
            onChange({
              ...mask,
              [key]: Number(event.currentTarget.value) / scale,
            })
          }
        />
      </label>
    );
  }

  return (
    <>
      <label className="field">
        Shape mask
        <select
          aria-label="Shape mask"
          value={mask?.mode ?? "off"}
          disabled={shapeFirst}
          onChange={(event) => {
            const mode = event.currentTarget.value;
            onChange(
              mode === "off"
                ? undefined
                : {
                    ...(mask ?? shapeMaskDefaults),
                    mode: mode as ShapeMaskSettings["mode"],
                    subjectAwareV1:
                      mode === "dither" ? mask?.subjectAwareV1 : undefined,
                  },
            );
          }}
        >
          <option value="off">Off</option>
          <option value="threshold">Threshold</option>
          <option value="dither">Dither</option>
        </select>
      </label>
      {shapeFirst ? (
        <p className="hint">Return to photo dots to use Shape mask.</p>
      ) : !mask ? (
        <p className="hint">
          Choose where dots go using the source tones, then color them with your
          markers.
        </p>
      ) : (
        <>
          <p className="hint">
            {mask.mode === "threshold"
              ? "Threshold leaves light areas as paper."
              : "Dither uses sparse dots to keep some light tones."}{" "}
            Changing the mask clears dot recoloring. Undo restores the previous
            artwork.
          </p>
          {range("Mask threshold", "threshold", 0, 100, 1, "%", 100)}
          <p className="hint">Raise the threshold for fewer dots.</p>
          {range("Local adaptation", "local", 0, 100, 1, "%", 100)}
          {mask.mode === "dither" && (
            <>
              <label className="check">
                <input
                  type="checkbox"
                  checked={mask.subjectAwareV1 === 1}
                  onChange={(event) =>
                    onChange({
                      ...mask,
                      subjectAwareV1: event.currentTarget.checked
                        ? 1
                        : undefined,
                    })
                  }
                />{" "}
                Subject-aware dither
              </label>
              {mask.subjectAwareV1 === 1 && (
                <>
                  <label className="range-label">
                    Background dot reduction
                    <span>{backgroundDotReduction}%</span>
                    <input
                      aria-label="Background dot reduction"
                      type="range"
                      min={0}
                      max={100}
                      value={backgroundDotReduction}
                      onChange={(event) =>
                        onBackgroundDotReduction(
                          Number(event.currentTarget.value),
                        )
                      }
                    />
                  </label>
                  <p className="hint">
                    Higher values quiet the estimated background. At 0% or
                    without a reliable subject estimate, the result uses
                    ordinary Dither. Use Preserve to protect a missed detail.
                  </p>
                  <button className="text-button" onClick={onEditImportance}>
                    Edit importance map
                  </button>
                </>
              )}
            </>
          )}
          {mask.mode === "threshold" &&
            range("Speck removal", "minSpeck", 0, 100, 1, " cells")}
          <details>
            <summary>
              {mask.mode === "threshold"
                ? "Mask contrast and coverage"
                : "Mask contrast"}
            </summary>
            {range("Mask contrast", "contrast", 0.5, 2, 0.05, "×")}
            {mask.mode === "threshold" &&
              range("Minimum cell coverage", "coverage", 0, 100, 1, "%", 100)}
          </details>
          <label className="check">
            <input
              type="checkbox"
              checked={mask.adaptive === 1 && referenceAvailable}
              disabled={!referenceAvailable}
              onChange={(event) =>
                onChange({
                  ...mask,
                  adaptive: event.currentTarget.checked ? 1 : undefined,
                })
              }
            />{" "}
            Use reference spacing for this mask
          </label>
          <p className="hint">
            {referenceAvailable
              ? "Shape mask starts with a regular grid. Reference spacing is optional."
              : "Select reference spacing under Letter placement to enable it for this mask."}
          </p>
        </>
      )}
    </>
  );
}
