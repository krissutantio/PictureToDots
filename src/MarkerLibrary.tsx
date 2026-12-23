import { useEffect, useState } from "react";
import { BookmarkPlus, Trash2 } from "lucide-react";
import { savedMarkerSets, saveMarkerSet, removeMarkerSet } from "./storage";
import { paletteIdentity } from "./symbols";
import type { Palette } from "./types";
import "./marker-library.css";

export function MarkerLibrary({
  palette,
  onApply,
}: {
  palette: Palette;
  onApply: (p: Palette) => void;
}) {
  const [sets, setSets] = useState<Palette[]>([]);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    savedMarkerSets()
      .then((items) => {
        if (live) setSets(items);
      })
      .catch(() => {
        if (live)
          setError("Could not read saved sets. Reopen Marker Sets to retry.");
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, []);
  const choice = sets.find((p) => p.name === selected);
  async function change(copy: Palette, remove = false) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (remove) await removeMarkerSet(copy.name);
      else await saveMarkerSet(copy);
      setSets(await savedMarkerSets());
      setSelected(remove ? "" : copy.name);
      if (!remove) setName("");
      setNote(
        remove
          ? "Saved copy deleted. Your active colors are unchanged."
          : "Copy saved on this device.",
      );
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === "ConstraintError"
          ? "That name is already in use. Choose another name."
          : e instanceof Error
            ? e.message
            : "Could not update saved marker sets.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="marker-library">
      <h3>Saved sets</h3>
      <p>
        Keep a copy of your colors, enabled markers and calibration records on
        this device. Later edits only affect the active set.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && name.trim())
            void change({ ...palette, name: name.trim() });
        }}
      >
        <input
          aria-label="Saved set name"
          placeholder="Name this copy"
          value={name}
          maxLength={100}
          disabled={busy}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
            setNote("");
          }}
        />
        <button disabled={busy || !name.trim()}>
          <BookmarkPlus size={15} />
          Save copy
        </button>
      </form>
      {sets.length > 0 && (
        <div className="saved-set-row">
          <select
            aria-label="Saved marker sets"
            disabled={busy}
            value={selected}
            onChange={(e) => {
              setSelected(e.target.value);
              setNote("");
              setError("");
            }}
          >
            <option value="">Choose a saved set</option>
            {sets.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name} · {p.markers.filter((m) => m.enabled).length} enabled
              </option>
            ))}
          </select>
          <button
            disabled={busy || !choice}
            onClick={() => {
              if (!choice) return;
              const changed =
                paletteIdentity(palette.markers) !==
                paletteIdentity(choice.markers);
              if (
                !confirm(
                  "Use “" +
                    choice.name +
                    "” as the active set? This replaces your current collection." +
                    (changed
                      ? " The page will be rebuilt and manual coloring cleared."
                      : "") +
                    " Saved copies stay unchanged.",
                )
              )
                return;
              onApply(structuredClone(choice));
              setError("");
              setNote("Applied to the open page.");
            }}
          >
            Use set
          </button>
          <button
            aria-label="Delete saved set"
            title="Delete saved set"
            disabled={busy || !choice}
            onClick={() => {
              if (
                choice &&
                confirm(
                  "Delete the saved copy “" +
                    choice.name +
                    "”? Your active colors and projects will be kept.",
                )
              )
                void change(choice, true);
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
