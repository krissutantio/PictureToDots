import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { useDismiss } from "./useDismiss";

const primary = ["Original", "Colored", "Template"];
const tools = [
  ["Compare", "Colored and blank pages"],
  ["Importance", "Brush areas to keep or simplify"],
  ["Strategies", "Compare conversion priorities"],
];

export function PreviewTabs({
  preview,
  onChange,
  showImportance,
  showStrategies,
}: {
  preview: string;
  onChange: (view: string) => void;
  showImportance: boolean;
  showStrategies: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  useDismiss(picker, trigger, expanded, setExpanded);
  const choose = (view: string) => {
    onChange(view);
    setExpanded(false);
  };
  return (
    <div className="preview-tabs">
      {primary.map((view) => (
        <button
          key={view}
          aria-pressed={preview === view}
          className={preview === view ? "active" : ""}
          onClick={() => choose(view)}
        >
          {view}
        </button>
      ))}
      <div className="view-picker" ref={picker}>
        <button
          ref={trigger}
          aria-label="More views"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className={!primary.includes(preview) ? "active" : ""}
        >
          {primary.includes(preview) ? "More views" : preview}{" "}
          <ChevronDown size={13} />
        </button>
        {expanded && (
          <div className="view-choices">
            {tools
              .filter(
                ([name]) =>
                  name === "Compare" ||
                  (name === "Importance" ? showImportance : showStrategies),
              )
              .map(([name, hint]) => (
                <button
                  key={name}
                  aria-label={name}
                  aria-pressed={preview === name}
                  onClick={() => {
                    choose(name);
                    trigger.current?.focus();
                  }}
                >
                  {name}
                  <small>{hint}</small>
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
