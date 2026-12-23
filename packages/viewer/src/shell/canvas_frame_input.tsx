/**
 * The canvas input of a canvas frame's documents, for the frames of a live
 * entry, whose adapter forwards the input, and for a previous version's
 * frames and a comparison's panes, which forward it with
 * `listenForCanvasInput`. The input moves the canvas of
 * `CanvasControlContext` that holds the frame, and keys use the shell's key
 * table. While a document of the frame reports keyboard focus, the
 * frame shows the focus glow. A press in a document of the frame, or a move
 * into it by Tab, makes the frame the canvas's active frame, and a frame that
 * is not active forwards its plain wheel, which pans the canvas. While
 * another frame is active, the frame dims.
 */

import { useCallback, useContext, useEffect, useState } from "react";

import type { CanvasInputEvent } from "@mokly/frame/internal";

import { CanvasActiveFrameContext } from "./canvas_active_frame.js";
import { CanvasFrameShownContext } from "./canvas_frame_shown.js";
import { routeFrameInput } from "./canvas_input.js";
import { CanvasControlContext } from "./canvas_stage.js";
import { useShellRoot } from "./root_context.js";
import { routeCanvasFrameKey } from "./shell_key_bindings.js";
import { useOptionalShellStore } from "./store_context.js";

/** The documents that show keyboard focus, by the frame element of each. */
type Focused = ReadonlySet<HTMLIFrameElement | null>;

/**
 * Whether keyboard focus is in the frame, in the document or shadow root that
 * holds it. The root keeps its active element while another tab or window has
 * keyboard focus, so the page must have it too. A script in a frame can report
 * a key while the reader is elsewhere.
 */
function hasFocus(frame: HTMLIFrameElement): boolean {
  const root = frame.getRootNode();
  return (
    frame.ownerDocument.hasFocus() &&
    "activeElement" in root &&
    root.activeElement === frame
  );
}

/** The focused documents after a focus event of the document in `frame`. */
function focusChange(
  current: Focused,
  frame: HTMLIFrameElement | null,
  visible: boolean,
): Focused {
  if (current.has(frame) === visible) return current;
  const next = new Set(current);
  if (visible) next.add(frame);
  else next.delete(frame);
  return next;
}

/**
 * The listener of a canvas frame's documents, whether one of them shows
 * keyboard focus, and whether they forward the plain wheel. Their wheel,
 * pinch and zoom keys move the canvas that holds the frame: a wheel or a
 * pinch zooms about its point in `frame`, and about the stage's centre when
 * the caller names no frame. A forwarded key goes through the shell's key
 * table while focus is in `frame`. `canvas-focus`
 * with `visible` lights the glow for the document in `frame`, and
 * `canvas-blur` or a focus without `visible` puts it out for that document,
 * so a frame whose two layers each hold a document keeps the glow while
 * either shows focus. The mount hook of a live frame sends `canvas-blur`
 * when it disposes of or replaces the document's mount.
 *
 * `key` names the frame among the frames of its canvas, and the panes of
 * one comparison frame share it, so they are active together. A
 * `canvas-press`, a `canvas-focus` with `visible` and a `selected` that turns
 * true make the frame active. `forwardScroll` is true while the canvas holds
 * another active frame or none, and false outside a canvas. `dimmed` is true
 * while the canvas holds another active frame that it shows, and false
 * while it holds none, in the compact layout, and outside a canvas.
 */
export function useCanvasFrameInput(
  key: string,
  selected = false,
): {
  dimmed: boolean;
  focusVisible: boolean;
  forwardScroll: boolean;
  listener: (event: CanvasInputEvent, frame?: HTMLIFrameElement) => void;
} {
  const control = useContext(CanvasControlContext);
  const elements = useShellRoot()?.elements;
  const store = useOptionalShellStore();
  const active = useContext(CanvasActiveFrameContext);
  const activate = active?.activate;
  const [focused, setFocused] = useState<Focused>(() => new Set());
  const show = active?.show;
  const shown = useContext(CanvasFrameShownContext);
  // The other frames dim only while the active frame shows on the canvas.
  useEffect(() => (shown ? show?.(key) : undefined), [key, show, shown]);
  useEffect(() => {
    if (selected) activate?.(key);
  }, [activate, key, selected]);
  const listener = useCallback(
    (event: CanvasInputEvent, frame?: HTMLIFrameElement) => {
      const element = frame ?? null;
      if (
        event.type === "canvas-press" ||
        (event.type === "canvas-focus" && event.visible)
      )
        activate?.(key);
      if (event.type === "canvas-press") return;
      if (event.type === "canvas-focus")
        setFocused((current) => focusChange(current, element, event.visible));
      else if (event.type === "canvas-blur")
        setFocused((current) => focusChange(current, element, false));
      else if (event.type === "canvas-key") {
        if (!frame || !hasFocus(frame)) return;
        routeCanvasFrameKey(
          event,
          elements,
          frame,
          control?.fixed ? null : control?.handle.current,
          store,
        );
      } else if (control) routeFrameInput(control, event, element);
    },
    [activate, control, elements, key, store],
  );
  return {
    dimmed: active?.dimmed(key) ?? false,
    focusVisible: focused.size > 0,
    forwardScroll: active ? !active.active(key) : false,
    listener,
  };
}
