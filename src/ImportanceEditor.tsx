import { useEffect, useRef, useState } from "react";
import type { Project } from "./types";
import type { ImportanceStroke, Point } from "./subject-types";
import { importanceMap } from "./features";
import { Undo2, Redo2, Eraser } from "lucide-react";
import "./importance-editor.css";

const sizes = [
  ["Fine", 0.015],
  ["Medium", 0.035],
  ["Broad", 0.08],
] as const;
const tools = [
  [1, "Preserve"],
  [-1, "Simplify"],
  [0, "Erase"],
] as const;

function Stroke({
  stroke,
  w,
  h,
  index,
}: {
  stroke: ImportanceStroke;
  w: number;
  h: number;
  index?: number;
}) {
  const { points, radius, value } = stroke;
  const r = radius * Math.min(w, h);
  const color = value > 0 ? "#ffc343" : "#2dc9ed";
  return (
    <g data-brush-stroke={index} opacity=".75">
      {points.length === 1 ? (
        <circle
          cx={points[0].x * w}
          cy={points[0].y * h}
          r={r}
          fill={color}
          stroke="#183047"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ) : (
        <polyline
          points={points.map((p) => p.x * w + "," + p.y * h).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={2 * r}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}
export function ImportanceEditor({
  project,
  onChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onCompare,
  canCompare,
}: {
  project: Project;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onCompare: () => void;
  canCompare: boolean;
  onChange: (strokes: ImportanceStroke[]) => void;
}) {
  const [brush, setBrush] = useState<1 | -1 | 0>(1),
    [radius, setRadius] = useState(0.035),
    [draft, setDraft] = useState<Point[]>([]),
    [heat, setHeat] = useState(""),
    [showHeat, setShowHeat] = useState(false),
    [showFaces, setShowFaces] = useState(false);
  const strokes = project.importanceStrokes || [];
  const full = strokes.length >= 500 && brush !== 0;
  const percent = Math.round(radius * 1000) / 10 + "%";
  const svg = useRef<SVGSVGElement>(null),
    active = useRef<{ id: number; stroke: ImportanceStroke } | null>(null);
  const a = project.analysis,
    w = a?.width || 150,
    h = a?.height || 200;
  useEffect(() => {
    if (!a || !showHeat) return;
    const map = importanceMap(
      w,
      h,
      project.settings.columns,
      project.settings,
      a,
      project.importanceStrokes || [],
      { x: 0, y: 0, width: 1, height: 1 },
      0,
    );
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!,
      pixels = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = map.importance[i];
      pixels.data[i * 4] = Math.round(250 * v);
      pixels.data[i * 4 + 1] = Math.round(180 * (1 - v));
      pixels.data[i * 4 + 2] = Math.round(210 * (1 - v));
      pixels.data[i * 4 + 3] = Math.round(90 + v * 75);
    }
    ctx.putImageData(pixels, 0, 0);
    setHeat(canvas.toDataURL());
  }, [a, project.settings, project.importanceStrokes, showHeat]);
  const point = (e: React.PointerEvent) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.current!.getScreenCTM()!.inverse(),
    );
    return {
      x: Math.max(0, Math.min(1, p.x / w)),
      y: Math.max(0, Math.min(1, p.y / h)),
    };
  };
  const cancel = () => {
    active.current = null;
    setDraft([]);
  };
  const start = (e: React.PointerEvent<SVGSVGElement>) => {
    if (active.current || !e.isPrimary || e.button !== 0 || full) return;
    if (brush === 0) {
      const hit = (e.target as Element).closest("[data-brush-stroke]");
      if (hit)
        onChange(
          strokes.filter(
            (_, i) => i !== Number(hit.getAttribute("data-brush-stroke")),
          ),
        );
      return;
    }
    const points = [point(e)];
    active.current = {
      id: e.pointerId,
      stroke: { value: brush, radius, points },
    };
    setDraft(points);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const gesture = active.current;
    if (gesture?.id !== e.pointerId) return;
    const { points } = gesture.stroke;
    const p = point(e),
      prev = points[points.length - 1];
    if (points.length >= 5000 || (p.x === prev.x && p.y === prev.y)) return;
    gesture.stroke.points = [...points, p];
    setDraft(gesture.stroke.points);
  };
  const finish = (e: React.PointerEvent<SVGSVGElement>) => {
    const gesture = active.current;
    if (gesture?.id !== e.pointerId) return;
    move(e);
    cancel();
    onChange([...strokes, gesture.stroke]);
  };
  return (
    <section className="importance-editor" aria-label="Detail brush">
      <div className="importance-tools">
        <h2>Detail brush</h2>
        <div className="brush-options" role="group" aria-label="Brush tool">
          {tools.map(([value, label]) => (
            <button
              key={label}
              aria-pressed={brush === value}
              onClick={() => setBrush(value)}
            >
              {value === 0 ? (
                <Eraser size={13} aria-hidden />
              ) : (
                <i className={value === 1 ? "preserve-dot" : "simplify-dot"} />
              )}
              {label}
            </button>
          ))}
        </div>
        <p className="brush-tip" role="status">
          {full
            ? "Stroke limit reached. Erase a stroke to keep painting."
            : brush === 0
              ? "Tap a painted mark to erase that whole stroke."
              : brush === 1
                ? "Tap eyes and small details. Drag along a collar or tie to keep its shape."
                : "Brush over distracting texture to reduce detail. Objects stay in the photo."}
        </p>

        <div className="brush-options" role="group" aria-label="Brush presets">
          {sizes.map(([name, size]) => (
            <button
              key={name}
              disabled={brush === 0}
              aria-pressed={radius === size}
              onClick={() => setRadius(size)}
            >
              {name}
            </button>
          ))}
        </div>
        <label className="range-label">
          Brush size <span>{percent}</span>
          <input
            type="range"
            aria-label="Importance brush size"
            disabled={brush === 0}
            aria-valuetext={percent}
            min=".01"
            max=".15"
            step=".005"
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="importance-actions">
        <div className="brush-history">
          <button
            aria-label="Undo brush stroke"
            title="Undo brush stroke"
            disabled={!canUndo}
            onClick={onUndo}
          >
            <Undo2 size={16} />
          </button>
          <button
            aria-label="Redo brush stroke"
            title="Redo brush stroke"
            disabled={!canRedo}
            onClick={onRedo}
          >
            <Redo2 size={16} />
          </button>
          <button
            aria-label="Clear importance edits"
            disabled={!strokes.length}
            onClick={() => onChange([])}
          >
            Clear all
          </button>
        </div>
        <button
          className="brush-compare"
          disabled={!canCompare}
          onClick={onCompare}
        >
          Compare artwork
        </button>
        {Object.keys(project.edits).length > 0 &&
          project.settings.priority !== "Color Accuracy" && (
            <p className="brush-tip">
              Changing strokes resets manual colors. Undo restores them.
            </p>
          )}
        {project.settings.shapeMask &&
          (project.settings.backgroundDotReduction ??
            project.settings.backgroundSimplification) === 0 && (
            <p className="brush-tip">
              Increase background dot reduction to see brush edits in this mask.
            </p>
          )}
        {project.settings.priority === "Color Accuracy" &&
          !project.settings.shapeMask && (
            <p className="brush-tip">
              Color Accuracy ignores brush edits. Choose Balanced to see their
              effect.
            </p>
          )}
        {project.settings.priority === "Subject Silhouette" && (
          <p className="brush-tip">
            Preserve keeps painted tones through face blur. Marker spacing still
            limits detail.
          </p>
        )}
        <div className="brush-overlays">
          <label>
            <input
              type="checkbox"
              disabled={!a}
              checked={showHeat}
              onChange={(e) => setShowHeat(e.target.checked)}
            />
            Show heatmap
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!a}
              checked={showFaces}
              onChange={(e) => setShowFaces(e.target.checked)}
            />
            Show detected landmarks &amp; edges
          </label>
        </div>
        {showHeat && (
          <p className="brush-tip">
            Warm areas get more priority. Cool areas get less.
          </p>
        )}
        {showFaces && (
          <p className="brush-tip">
            Gold lines estimate facial features. White marks show possible
            edges.
          </p>
        )}
        {!a && (
          <p className="brush-tip">
            Photo analysis is needed for overlays. You can still paint.
          </p>
        )}
        <p className="brush-tip">
          Your strokes follow the original photo across crops and art modes.
        </p>
      </div>
      <div
        className="importance-canvas"
        style={{
          aspectRatio: w + "/" + h,
          width: `calc(var(--brush-height) * ${w / h})`,
        }}
      >
        <svg
          ref={svg}
          viewBox={`0 0 ${w} ${h}`}
          role="img"
          aria-label="Importance map; drag to paint priority"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onLostPointerCapture={(e) => {
            if (active.current?.id === e.pointerId) cancel();
          }}
          onPointerCancel={(e) => {
            if (active.current?.id === e.pointerId) cancel();
          }}
        >
          <image
            href={project.image}
            width={w}
            height={h}
            preserveAspectRatio="none"
          />
          {a && showHeat && heat && <image href={heat} width={w} height={h} />}
          {a && showHeat && (
            <rect
              x={a.box.x * w}
              y={a.box.y * h}
              width={a.box.width * w}
              height={a.box.height * h}
              fill="none"
              stroke="#f6d88e"
              strokeWidth=".8"
              strokeDasharray="3 2"
            />
          )}
          {showFaces &&
            a?.faces.flatMap((face, f) =>
              [
                ...face.groups.eyes,
                ...face.groups.brows,
                face.groups.nose,
                face.groups.mouth,
                face.groups.oval,
              ].map((points, i) => (
                <polyline
                  key={`${f}-${i}`}
                  points={points.map((p) => `${p.x * w},${p.y * h}`).join(" ")}
                  fill="none"
                  stroke="#ffe9a2"
                  strokeWidth=".7"
                />
              )),
            )}
          {showFaces &&
            a?.edges.map((v, i) =>
              v > 0.7 && a.saliency[i] > 0.4 ? (
                <rect
                  key={i}
                  x={i % w}
                  y={Math.floor(i / w)}
                  width="1"
                  height="1"
                  fill="white"
                  opacity=".55"
                />
              ) : null,
            )}
          {strokes.map((stroke, i) => (
            <Stroke key={i} index={i} w={w} h={h} stroke={stroke} />
          ))}
          {draft.length > 0 && active.current && (
            <Stroke w={w} h={h} stroke={active.current.stroke} />
          )}
        </svg>
      </div>
    </section>
  );
}
