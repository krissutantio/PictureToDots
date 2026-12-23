import { useRef, useState } from "react";
import {
  BookOpen,
  FolderOpen,
  Home,
  Leaf,
  Menu,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useDismiss } from "./useDismiss";

const destinations = [
  ["Home", Home],
  ["Create", Plus],
  ["My Projects", FolderOpen],
  ["Marker Sets", Leaf],
  ["Notebook Builder", BookOpen],
  ["Manufacturing Guide", SlidersHorizontal],
] as const;

export function AppNavigation({
  tab,
  onSelect,
  ready,
}: {
  tab: string;
  onSelect: (page: string) => void;
  ready: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismiss(root, trigger, expanded, setExpanded);
  const links = destinations.map(([name, Icon]) => (
    <button
      key={name}
      className={tab === name ? "active" : ""}
      aria-current={tab === name ? "page" : undefined}
      disabled={name === "Notebook Builder" && !ready}
      onClick={() => {
        if (expanded) trigger.current?.focus();
        setExpanded(false);
        onSelect(name);
      }}
    >
      <Icon size={16} />
      <span>{name}</span>
    </button>
  ));
  return (
    <nav ref={root} aria-label="Main navigation">
      {links.slice(0, 2)}
      <button
        className="nav-toggle"
        aria-controls="studio-destinations"
        aria-expanded={expanded}
        ref={trigger}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <X size={18} /> : <Menu size={18} />}
        <span>Menu</span>
      </button>
      <div
        id="studio-destinations"
        className={expanded ? "nav-links expanded" : "nav-links"}
      >
        {links.slice(2)}
      </div>
    </nav>
  );
}
