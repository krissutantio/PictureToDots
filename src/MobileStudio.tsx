import {
  Camera,
  SlidersHorizontal,
  Palette,
  PenLine,
  Download,
  Eye,
} from "lucide-react";
import { useRef } from "react";

export type MobilePanel = "steps" | "preview" | "colors" | "edit" | "export";

export function MobileStudioNav({
  panel,
  step,
  onSelect,
}: {
  panel: MobilePanel;
  step: number;
  onSelect: (panel: MobilePanel, step?: number) => void;
}) {
  const tabs = [
    { label: "Picture", icon: Camera, panel: "steps", step: 1 },
    { label: "Style", icon: SlidersHorizontal, panel: "steps", step: 2 },
    { label: "Colors", icon: Palette, panel: "colors" },
    { label: "Edit", icon: PenLine, panel: "edit" },
    { label: "Export", icon: Download, panel: "export" },
  ] as const;
  return (
    <nav
      className="mobile-workspace-tabs mobile-studio-nav"
      aria-label="Studio tools"
    >
      {tabs.map(({ label, icon: Icon, panel: target, ...options }) => {
        const active =
          panel === target &&
          (target !== "steps" ||
            (label === "Picture" ? step === 1 : step !== 1));
        return (
          <button
            key={label}
            className={active ? "active" : ""}
            aria-pressed={active}
            onClick={() =>
              onSelect(target, "step" in options ? options.step : undefined)
            }
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}

export function MobileSheetHeader({
  size,
  onSizeChange,
  onClose,
}: {
  size: number;
  onSizeChange: (size: number) => void;
  onClose: () => void;
}) {
  const start = useRef<{ y: number; size: number; height: number } | null>(
    null,
  );
  const update = (next: number) =>
    onSizeChange(Math.min(68, Math.max(24, next)));
  return (
    <div className="mobile-sheet-header">
      <div
        className="mobile-sheet-grip"
        role="slider"
        aria-label="Resize controls"
        aria-valuemin={24}
        aria-valuemax={68}
        aria-valuenow={size}
        aria-orientation="vertical"
        tabIndex={0}
        onPointerDown={(e) => {
          const height =
            e.currentTarget.closest(".workspace")?.clientHeight || 600;
          start.current = { y: e.clientY, size, height };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current)
            update(
              Math.round(
                start.current.size +
                  ((start.current.y - e.clientY) * 100) / start.current.height,
              ),
            );
        }}
        onPointerUp={() => {
          start.current = null;
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onKeyDown={(e) => {
          if (
            e.key === "ArrowUp" ||
            e.key === "ArrowDown" ||
            e.key === "Home" ||
            e.key === "End"
          ) {
            e.preventDefault();
            update(
              e.key === "Home"
                ? 24
                : e.key === "End"
                  ? 68
                  : size + (e.key === "ArrowUp" ? 8 : -8),
            );
          }
        }}
      >
        <span />
      </div>
      <button type="button" onClick={onClose}>
        <Eye size={17} aria-hidden="true" /> Preview
      </button>
    </div>
  );
}
