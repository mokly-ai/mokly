/**
 * The zoom input over the shell's chrome: ⌘ or Ctrl with the wheel, a
 * trackpad pinch, which arrives as a wheel event with Ctrl, and Safari's
 * trackpad pinch over the panels, the top bar and every other part of the
 * shell outside the canvas. The browser would zoom the whole page for this
 * input, which never helps a reader of the canvas, so the input zooms the
 * canvas instead. The canvas's own gestures take the input over the canvas,
 * and a frame's document forwards its own, so this listener leaves both. A
 * touch pinch keeps the page's zoom: Safari sends it as the same gesture
 * events, and a trackpad sends no touch events, so the listener leaves each
 * gesture that starts while a finger touches the screen. The first finger's
 * `touchstart` comes before the gesture, whichever order the second finger's
 * `touchstart` and the `gesturestart` take.
 */

import { useEffect } from "react";
import type { RefObject } from "react";

import {
  bindGestureScale,
  wheelPixels,
  wheelZoom,
  type CanvasStageHandle,
} from "@mokly/ui/canvas-stage";

import { useShellRoot } from "./root_context.js";

/** Whether the canvas shows, which a comparison's state in its place hides. */
export function canvasShown(canvas: HTMLElement): boolean {
  return typeof canvas.checkVisibility === "function"
    ? canvas.checkVisibility()
    : canvas.offsetParent !== null;
}

/** Bind wheel and trackpad zoom over the shell's chrome. */
export function useChromeZoom(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  embedded: boolean,
): void {
  const root = useShellRoot()?.elements.root;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const target = embedded ? root?.current : element.ownerDocument;
    if (!target) return;
    return bindChromeZoom(target, {
      canvas: element,
      shown: () => canvasShown(element),
      zoomBy: (factor) => handle.current?.zoomBy(factor),
    });
  }, [canvas, embedded, handle, root]);
}

/** What the chrome's zoom moves. */
export interface ChromeZoomTarget {
  /** The canvas, whose own gestures take the input over it. */
  canvas: HTMLElement;
  /** Whether the canvas shows; while it does not, the page keeps the input. */
  shown(): boolean;
  /** Multiply the canvas's zoom by a factor. */
  zoomBy(factor: number): void;
}

/** The number of fingers on the screen after a touch event. */
function touchCount(event: Event): number {
  const { touches } = event as Partial<TouchEvent>;
  return typeof touches?.length === "number" ? touches.length : 0;
}

/**
 * Bind the zoom input of the chrome on `target`, such as the document of a
 * standalone shell or the root of an embedded one. The touches count on the
 * target's whole document, also for an embedded root, so a finger that lands
 * on the host page still counts; those listeners only read. Input over the
 * canvas, input that another listener took, a touch pinch, and input while
 * the canvas does not show keep their default. The returned function removes
 * every listener.
 */
export function bindChromeZoom(
  target: EventTarget,
  zoom: ChromeZoomTarget,
): () => void {
  // The fingers of the latest touch event, which a lost `touchend` cannot
  // leave wrong for long, as a running count could.
  let fingers = 0;
  const touched = (event: Event) => {
    fingers = touchCount(event);
  };
  const takes = (event: Event): boolean =>
    !event.defaultPrevented &&
    !(event.target instanceof Node && zoom.canvas.contains(event.target)) &&
    zoom.shown();

  const wheel = (event: Event) => {
    const { ctrlKey, deltaMode, deltaY, metaKey } = event as WheelEvent;
    if (!(ctrlKey || metaKey) || !takes(event)) return;
    event.preventDefault();
    const pixels = wheelPixels(deltaY, deltaMode, zoom.canvas.clientHeight);
    if (pixels !== 0) zoom.zoomBy(wheelZoom(1, pixels));
  };

  const touches: EventTarget =
    target instanceof Node ? (target.ownerDocument ?? target) : target;
  const touch = { capture: true, passive: true };
  for (const type of ["touchstart", "touchend", "touchcancel"])
    touches.addEventListener(type, touched, touch);
  target.addEventListener("wheel", wheel, { passive: false });
  const unbindPinch = bindGestureScale(target, {
    accepts: (event) => fingers === 0 && takes(event),
    zoom: (factor) => zoom.zoomBy(factor),
  });
  return () => {
    unbindPinch();
    target.removeEventListener("wheel", wheel);
    for (const type of ["touchstart", "touchend", "touchcancel"])
      touches.removeEventListener(type, touched, touch);
  };
}
