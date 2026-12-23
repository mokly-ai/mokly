/**
 * The shell-wide input of the routed canvas: its keys and the zoom input over
 * the shell's chrome. Each binds on the whole document of a standalone shell,
 * and only on an embedded root, so the host page keeps its own input.
 */

import { useEffect } from "react";
import type { RefObject } from "react";

import {
  canvasKeyCommand,
  type CanvasStageHandle,
} from "@mokly/ui/canvas-stage";

import { bindChromeZoom } from "./canvas_chrome_zoom.js";
import { useShellRoot } from "./root_context.js";

/** Whether the canvas shows, which a comparison's state in its place hides. */
function shown(canvas: HTMLElement): boolean {
  return typeof canvas.checkVisibility === "function"
    ? canvas.checkVisibility()
    : canvas.offsetParent !== null;
}

/**
 * Bind the canvas's keys: on the whole document of a standalone shell, and
 * only on an embedded root, so the host page keeps its own keys. The keys
 * act while the canvas shows, and not while it holds its section `fixed`.
 */
export function useCanvasKeys(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  embedded: boolean,
  fixed: boolean,
): void {
  const root = useShellRoot()?.elements.root;
  useEffect(() => {
    const element = canvas.current;
    if (!element || fixed) return;
    const target: EventTarget | null | undefined = embedded
      ? root?.current
      : element.ownerDocument;
    if (!target) return;
    const keydown = (event: Event) => {
      const key = event as KeyboardEvent;
      const command = canvasKeyCommand(key);
      if (!command || !shown(element)) return;
      key.preventDefault();
      handle.current?.run(command);
    };
    target.addEventListener("keydown", keydown);
    return () => target.removeEventListener("keydown", keydown);
  }, [canvas, embedded, fixed, handle, root]);
}

/**
 * Zoom the canvas about the stage's centre for the zoom input over the
 * shell's chrome, such as the panels and the top bar, which `bindChromeZoom`
 * reads. The listener binds on the whole document of a standalone shell,
 * and only on an embedded root, so the host page keeps its own input.
 */
export function useChromeZoom(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  embedded: boolean,
): void {
  const root = useShellRoot()?.elements.root;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const target: EventTarget | null | undefined = embedded
      ? root?.current
      : element.ownerDocument;
    if (!target) return;
    return bindChromeZoom(target, {
      canvas: element,
      shown: () => shown(element),
      zoomBy: (factor) => handle.current?.zoomBy(factor),
    });
  }, [canvas, embedded, handle, root]);
}
