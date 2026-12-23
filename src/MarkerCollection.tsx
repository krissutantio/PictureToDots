import { Plus, Search } from "lucide-react";
import { useState } from "react";
import type { Marker, Palette } from "./types";
import "./marker-collection.css";

export function MarkerSummary({ palette }: { palette: Palette }) {
  const enabled = palette.markers.filter((marker) => marker.enabled).length;
  const recordedIds = new Set(
    palette.calibration?.captures.flatMap((capture) => capture.markerIds) ?? [],
  );
  const recorded = palette.markers.filter((marker) =>
    recordedIds.has(marker.id),
  ).length;
  return (
    <div className="marker-overview">
      <dl>
        <div>
          <dt>Markers in set</dt>
          <dd>{palette.markers.length}</dd>
        </div>
        <div>
          <dt>Enabled markers</dt>
          <dd>{enabled}</dd>
        </div>
        <div>
          <dt>Disabled markers</dt>
          <dd>{palette.markers.length - enabled}</dd>
        </div>
        <div>
          <dt>Recorded swatches</dt>
          <dd>{recorded}</dd>
        </div>
      </dl>
      <div className="marker-overview-note">
        <strong>
          {palette.verified
            ? "User-verified palette"
            : "Approximate screen colors"}
        </strong>
        <p>
          Recorded swatches have a saved calibration capture. Review current
          colors on your own paper; the screen and scan cannot guarantee a
          physical ink match.
        </p>
      </div>
    </div>
  );
}

export function MarkerCollection({
  palette,
  onChange,
}: {
  palette: Palette;
  onChange: (palette: Palette) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [editingMarker, setEditingMarker] = useState<string>();
  const enabledCount = palette.markers.filter(
    (marker) => marker.enabled,
  ).length;
  const full = palette.markers.length >= 100;
  const query = search.trim().toLowerCase();
  const visible = palette.markers
    .map((marker, index) => ({ marker, index }))
    .filter(
      ({ marker }) =>
        (status === "all" || marker.enabled === (status === "enabled")) &&
        (!query ||
          marker.id === editingMarker ||
          marker.name.toLowerCase().includes(query) ||
          marker.code?.toLowerCase().includes(query)),
    );
  function updateMarker(index: number, patch: Partial<Marker>) {
    onChange({
      ...palette,
      markers: palette.markers.map((marker, i) =>
        i === index ? { ...marker, ...patch } : marker,
      ),
    });
  }
  function clearFilters() {
    setSearch("");
    setStatus("all");
  }
  function addMarker() {
    if (full) return;
    clearFilters();
    onChange({
      ...palette,
      markers: [
        ...palette.markers,
        {
          id: crypto.randomUUID(),
          name: "My marker",
          hex: "#808080",
          enabled: true,
        },
      ],
    });
  }
  return (
    <section
      className="marker-collection"
      aria-labelledby="marker-collection-title"
    >
      <div className="marker-collection-heading">
        <div>
          <h2 id="marker-collection-title">Manage markers</h2>
          <p>
            Enable the inks you own. Edit names, numbers and estimated screen
            colors. Keep at least one ink enabled.
            {full && " The 100-marker limit has been reached."}
          </p>
        </div>
        <button disabled={full} onClick={addMarker}>
          <Plus size={16} /> Add a marker
        </button>
      </div>
      <div className="marker-collection-filters">
        <label>
          <span>Search markers</span>
          <div className="marker-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search markers"
              placeholder="Name or marker code"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </label>
        <label>
          <span>Marker status</span>
          <select
            aria-label="Marker status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">All markers</option>
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
          </select>
        </label>
        <button disabled={!search && status === "all"} onClick={clearFilters}>
          Clear filters
        </button>
      </div>
      <p className="marker-result-count" aria-live="polite">
        Showing {visible.length} of {palette.markers.length} markers
      </p>
      {!visible.length && (
        <p className="marker-no-results">No matching markers.</p>
      )}
      <div className="swatch-grid">
        {visible.map(({ marker: m, index: i }) => (
          <div className="marker-editor" key={m.id} data-enabled={m.enabled}>
            <div className="marker-editor-swatch">
              <input
                aria-label={`Swatch ${m.name}`}
                type="color"
                value={m.hex}
                onChange={(e) => updateMarker(i, { hex: e.target.value })}
              />
              <small>{m.hex.toUpperCase()}</small>
            </div>
            <div className="marker-editor-fields">
              <label>
                Name
                <input
                  aria-label={`Marker ${i + 1} name`}
                  value={m.name}
                  onFocus={() => setEditingMarker(m.id)}
                  onBlur={() => setEditingMarker(undefined)}
                  onChange={(e) => updateMarker(i, { name: e.target.value })}
                />
              </label>
              <label>
                Marker code
                <input
                  aria-label={`Marker ${i + 1} manufacturer code`}
                  placeholder="If known"
                  value={m.code || ""}
                  onFocus={() => setEditingMarker(m.id)}
                  onBlur={() => setEditingMarker(undefined)}
                  onChange={(e) => updateMarker(i, { code: e.target.value })}
                />
              </label>
              <label className="marker-editor-enable">
                <input
                  aria-label={`Enable ${m.name}`}
                  type="checkbox"
                  checked={m.enabled}
                  disabled={m.enabled && enabledCount === 1}
                  onChange={(e) =>
                    updateMarker(i, { enabled: e.target.checked })
                  }
                />{" "}
                {m.enabled ? "Enabled" : "Disabled"}
              </label>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
