import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";

/** Whether the focused control left the page or no longer takes the focus. */
export function focusLost(): boolean {
  const active = document.activeElement;
  return (
    active === null ||
    active === document.body ||
    active.matches(':disabled, [aria-disabled="true"]')
  );
}

/** Give the focus to the first control in `root` that a selector finds. */
function focusFirst(root: HTMLElement, selectors: readonly string[]): void {
  for (const selector of selectors) {
    const control = root.querySelector<HTMLElement>(selector);
    if (control === null) continue;
    control.focus();
    return;
  }
}

/**
 * The focus of a reader whose own press replaces the control that they
 * pressed, such as a row that opens its thread. The press names where the
 * focus goes, and the focus moves once `view` changes, and only when it was
 * lost. A change that the reader did not make moves no focus.
 */
export function useFocusHandoff(
  view: string,
  root: RefObject<HTMLElement | null>,
): (...selectors: string[]) => void {
  const next = useRef<readonly string[]>([]);
  useEffect(() => {
    const selectors = next.current;
    next.current = [];
    if (selectors.length > 0 && root.current !== null && focusLost())
      focusFirst(root.current, selectors);
  }, [view, root]);
  return useCallback((...selectors: string[]) => {
    next.current = selectors;
  }, []);
}

/**
 * The focus of a composer over its write. The field stands still while the
 * write works, and the send control of an empty field takes no press, so
 * the field takes the focus back when the write that the reader sent from the
 * composer ends. After a refusal, Try again keeps a focus that it has.
 */
export function useComposerFocus(input: {
  working: boolean;
  refused: boolean;
}): { box: RefObject<HTMLDivElement | null>; onSend: () => void } {
  const { working, refused } = input;
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    const root = box.current;
    if (working || !inside.current || root === null) return;
    inside.current = false;
    const held = root.contains(document.activeElement);
    if (focusLost() || (held && !refused)) focusFirst(root, ["textarea"]);
  }, [working, refused]);
  const onSend = useCallback(() => {
    inside.current = box.current?.contains(document.activeElement) === true;
  }, []);
  return { box, onSend };
}
