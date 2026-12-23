/**
 * The Escape of the canvas, which the active frame of `canvas_active_frame.ts`
 * hears: it steps the canvas selection up one level, through the canvas's
 * owner, and ends the active frame unless the step keeps it. It acts on the
 * whole document of a standalone shell and only on an embedded root, so the
 * host page keeps its own keys. A frame's document forwards an Escape that
 * neither its own listeners nor its text fields took, and that Escape acts
 * under the same rule. A text field and the row of the catalogue's search keep
 * their Escape, and Highlight components and a host pick end first: an Escape
 * that ends them does nothing more.
 */

import { useEffect, useRef } from "react";

import { listenForShellKeys } from "./canvas_input.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { useShellRoot } from "./root_context.js";
import { useShellStore } from "./store_context.js";

/**
 * Whether a key press belongs to a text field or to the row of the
 * catalogue's search, whose buttons close the search. Each keeps its Escape.
 */
function keepsEscape(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      "input, select, textarea, [contenteditable], [data-mokly-search-row]",
    ) !== null
  );
}

/** Run `onEscape` for each Escape of the canvas, until the caller unmounts. */
export function useCanvasEscape(onEscape: () => void): void {
  const store = useShellStore();
  const registry = useOptionalShellFrameRegistry();
  const root = useShellRoot()?.elements.root;
  const embedded = store.context.embedded ?? false;
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    const element = root?.current;
    if (!element) return;
    const target: EventTarget = embedded ? element : element.ownerDocument;
    const escape = () => {
      const active = registry?.inspection.getSnapshot().active?.kind;
      if (active === "workspace" || active === "pick") return;
      latest.current();
    };
    const keydown = (event: Event) => {
      if (
        (event as KeyboardEvent).key !== "Escape" ||
        event.defaultPrevented ||
        keepsEscape(event.target)
      )
        return;
      escape();
    };
    target.addEventListener("keydown", keydown);
    const stop = listenForShellKeys(target, (key) => {
      if (key === "escape") escape();
    });
    return () => {
      target.removeEventListener("keydown", keydown);
      stop();
    };
  }, [embedded, registry, root]);
}
