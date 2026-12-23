/**
 * The canvas's keys, which the routed entry's canvas registers in the shell's
 * key table while it shows: the zoom keys, Zoom to selection, which zooms to
 * the selection that the canvas draws, and Space, which holds the canvas's
 * hand until its release, so a drag pans the canvas also over a frame. A
 * frame's page keeps its own Space, so the hand starts only from the shell's
 * document, and it ends when the window loses focus, such as to a frame.
 */

import { useLayoutEffect, useRef, type RefObject } from "react";

import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";

import { canvasShown } from "./canvas_chrome_zoom.js";
import { useShellRoot } from "./root_context.js";
import { useShellKeyAction } from "./shell_key_bindings.js";

/** The commands of the canvas's handle that its keys run. */
type CanvasKeyHandle = Pick<
  CanvasStageHandle,
  "holdHand" | "releaseHand" | "run" | "zoomToBox"
>;

/**
 * Zoom the canvas to the drawn selection, and return whether it did: not
 * while the canvas does not show, or draws no selection.
 */
function zoomToSelection(
  canvas: HTMLElement | null,
  handle: Pick<CanvasStageHandle, "zoomToBox"> | null,
  selection: Element | null,
): boolean {
  if (!canvas || !handle || !selection || !canvasShown(canvas)) return false;
  if (!canvas.contains(selection)) return false;
  const box = selection.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return false;
  handle.zoomToBox(box);
  return true;
}

/**
 * Hold the canvas's hand until Space is released, or the window loses
 * focus. Returns the release, or nothing when the canvas does not take the
 * hand, such as while the pointer is not over it.
 */
function holdCanvasHand(
  canvas: HTMLElement,
  handle: Pick<CanvasStageHandle, "holdHand" | "releaseHand">,
  released: () => void,
): (() => void) | undefined {
  const view = canvas.ownerDocument.defaultView;
  if (!view || !canvasShown(canvas) || !handle.holdHand()) return undefined;
  const release = () => {
    view.removeEventListener("keyup", keyup, true);
    view.removeEventListener("blur", release);
    handle.releaseHand();
    released();
  };
  const keyup = (event: KeyboardEvent) => {
    if (event.key === " ") release();
  };
  view.addEventListener("keyup", keyup, true);
  view.addEventListener("blur", release);
  return release;
}

/** Register the keys of the canvas whose element and handle the refs hold. */
export function useCanvasStageKeys(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasKeyHandle | null>,
  fixed = false,
): void {
  const selection = useShellRoot()?.elements.selection;
  useShellKeyAction(
    "zoom",
    fixed
      ? undefined
      : (command) => {
          const element = canvas.current;
          const stage = handle.current;
          if (!element || !stage || !canvasShown(element)) return false;
          stage.run(command);
          return true;
        },
  );
  useShellKeyAction(
    "zoomToSelection",
    fixed
      ? undefined
      : () =>
          zoomToSelection(
            canvas.current,
            handle.current,
            selection?.current ?? null,
          ),
  );
  const release = useRef<() => void>(undefined);
  useLayoutEffect(() => () => release.current?.(), [fixed]);
  useShellKeyAction(
    "holdHand",
    fixed
      ? undefined
      : () => {
          // A held Space repeats its keydown, which keeps the hand.
          if (release.current) return true;
          const element = canvas.current;
          const stage = handle.current;
          if (!element || !stage) return false;
          release.current = holdCanvasHand(element, stage, () => {
            release.current = undefined;
          });
          return release.current !== undefined;
        },
  );
}
