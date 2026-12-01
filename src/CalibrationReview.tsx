import { useEffect, useRef, useState } from "react";
import {
  captureTextLimit,
  isSwatchHex,
  recordCalibration,
} from "./calibration";
import type { SwatchSample } from "./calibration";
import { MarkerGlyph } from "./MarkerGlyph";
import type { Palette } from "./types";

export function CalibrationReview({
  palette,
  samples,
  sheet,
  onApply,
  onCancel,
}: {
  palette: Palette;
  samples: SwatchSample[];
  sheet: number;
  onApply: (palette: Palette) => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState(() =>
    samples.map((sample) => ({
      ...sample,
      reviewed: sample.sampled,
      included: !sample.likelyBlank,
    })),
  );
  const lastCapture = palette.calibration?.captures.at(-1);
  const reuseConditions = lastCapture?.paper === palette.paper;
  const [paper, setPaper] = useState(palette.paper);
  const [lighting, setLighting] = useState(
    reuseConditions ? lastCapture.lighting : "",
  );
  const [conditions, setConditions] = useState(
    reuseConditions ? lastCapture.conditions : "",
  );
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  type DraftRow = (typeof rows)[number];
  function updateRow(index: number, patch: Partial<DraftRow>) {
    setRows((items) =>
      items.map((item) =>
        item.index === index ? { ...item, ...patch } : item,
      ),
    );
  }
  const included = rows.filter((row) => row.included);
  const invalid = included.some((row) => !isSwatchHex(row.reviewed));
  function cancel() {
    dialog.current?.close();
    onCancel();
  }

  return (
    <dialog
      className="page-size-comparison calibration-review"
      ref={dialog}
      aria-labelledby="calibration-review-title"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
    >
      <div className="page-comparison-heading">
        <h2 id="calibration-review-title">Review calibration swatches</h2>
        <button onClick={cancel}>Cancel calibration review</button>
      </div>
      <p className="hint">
        Chart sheet {sheet}. Review the sampled colors against your filled
        chart. Pale samples close to the white reference start unchecked.
      </p>
      <div className="calibration-capture-fields">
        <label className="field">
          Paper / calibration profile
          <input
            value={paper}
            onChange={(event) => setPaper(event.target.value)}
          />
        </label>
        <label className="field">
          Lighting
          <input
            value={lighting}
            maxLength={captureTextLimit}
            onChange={(event) => setLighting(event.target.value)}
          />
        </label>
        <label className="field">
          Capture conditions
          <input
            value={conditions}
            maxLength={captureTextLimit}
            onChange={(event) => setConditions(event.target.value)}
            placeholder="Scanner or camera, exposure, ink dry-down"
          />
        </label>
      </div>
      <div className="calibration-review-list">
        {rows.map(
          ({ index, marker, sampled, likelyBlank, reviewed, included }) => {
            const label = marker.code ? `Marker #${marker.code}` : marker.name;
            return (
              <fieldset key={index} className="calibration-swatch-row">
                <legend>
                  <MarkerGlyph marker={marker} index={index} /> {label}
                </legend>
                <div className="calibration-swatch-fields">
                  <div className="calibration-value">
                    <span style={{ background: marker.hex }} />
                    <div>
                      Current<code>{marker.hex}</code>
                    </div>
                  </div>
                  <div className="calibration-value">
                    <span style={{ background: sampled }} />
                    <div>
                      Sampled<code>{sampled}</code>
                    </div>
                  </div>
                  <label className="field calibration-reviewed-hex">
                    Reviewed hex
                    <div>
                      <span
                        aria-hidden="true"
                        style={{
                          background: isSwatchHex(reviewed)
                            ? reviewed
                            : "transparent",
                        }}
                      />
                      <input
                        aria-label={`Reviewed color for ${label}`}
                        aria-invalid={included && !isSwatchHex(reviewed)}
                        value={reviewed}
                        maxLength={7}
                        placeholder="#RRGGBB"
                        spellCheck={false}
                        onChange={(event) =>
                          updateRow(index, { reviewed: event.target.value })
                        }
                      />
                    </div>
                  </label>
                  <button
                    className="text-button"
                    aria-label={`Reset ${label} to sampled color`}
                    disabled={reviewed === sampled}
                    onClick={() => updateRow(index, { reviewed: sampled })}
                  >
                    Reset sampled color
                  </button>
                  <label className="check">
                    <input
                      type="checkbox"
                      aria-label={`Apply ${label}`}
                      checked={included}
                      onChange={(event) =>
                        updateRow(index, { included: event.target.checked })
                      }
                    />
                    Apply
                  </label>
                </div>
                {likelyBlank && (
                  <p className="hint">
                    Close to the white reference. Include if this is the
                    intended ink.
                  </p>
                )}
              </fieldset>
            );
          },
        )}
      </div>
      {invalid && (
        <p role="alert">
          Enter a color in #RRGGBB format for every checked swatch.
        </p>
      )}
      <p className="hint">
        A change to ink colors reprocesses the open artwork and clears manual
        recoloring. Other swatches stay as they are.
      </p>
      <div className="page-comparison-actions">
        <span role="status">
          {included.length} of {rows.length} swatches selected
        </span>
        <button
          className="primary"
          disabled={!included.length || invalid}
          onClick={() => {
            if (!included.length || invalid) return;
            const colors = new Map(
              included.map(({ index, reviewed }) => [index, reviewed]),
            );
            const capture = {
              sheet,
              paper,
              lighting: lighting.trim(),
              conditions: conditions.trim(),
              markerIds: [...new Set(included.map(({ marker }) => marker.id))],
            };
            dialog.current?.close();
            onApply(recordCalibration(palette, capture, colors));
          }}
        >
          Apply reviewed swatches
        </button>
      </div>
    </dialog>
  );
}
