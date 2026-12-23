import { useEffect, type RefObject } from "react";

// Taps on Safari do not always move focus to a button.
export function useDismiss(
  root: RefObject<HTMLElement | null>,
  trigger: RefObject<HTMLButtonElement | null>,
  expanded: boolean,
  setExpanded: (value: boolean) => void,
) {
  useEffect(() => {
    if (!expanded) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExpanded(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [root, trigger, expanded, setExpanded]);
}
