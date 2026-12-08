/**
 * Safari's pinch. WebKit sends a trackpad pinch, and a two-finger pinch on
 * iOS, as `gesturestart`, `gesturechange` and `gestureend`, whose `scale`
 * grows from the start of the gesture. Each later event zooms by its scale
 * over the scale before it. `bindGestureScale` reads that factor on any
 * target, such as the canvas or a host's chrome around it, and
 * `bindGesturePinch` zooms the canvas about the gesture's point with it.
 */

import type { CanvasPoint } from "./canvas-view.js";

/** The fields of WebKit's `GestureEvent` that the pinch reads. */
interface GestureFields {
  clientX?: unknown;
  clientY?: unknown;
  scale?: unknown;
}

/** A gesture event's scale, when it is a positive, finite number. */
function scaleOf(event: Event): number | undefined {
  const { scale } = event as GestureFields;
  return typeof scale === "number" && Number.isFinite(scale) && scale > 0
    ? scale
    : undefined;
}

/** What one target does with Safari's pinch. */
export interface GestureScaleHandlers {
  /**
   * Whether the target takes a gesture, asked at its `gesturestart`. Each
   * event of a gesture that it takes cancels the page's own zoom; each event
   * of one that it leaves keeps its default and zooms nothing.
   */
  accepts(event: Event): boolean;
  /** Zoom by a factor, the scale of `event` over the scale before it. */
  zoom(factor: number, event: Event): void;
}

/**
 * Bind Safari's pinch on one target. The answer of `accepts` at a gesture's
 * start holds until its end, so a gesture never changes hands halfway, and
 * a gesture without a start asks at each event. The returned function
 * removes the listeners.
 */
export function bindGestureScale(
  target: EventTarget,
  handlers: GestureScaleHandlers,
): () => void {
  let previous = 1;
  let taken: boolean | undefined;
  const start = (event: Event) => {
    taken = handlers.accepts(event);
    if (!taken) return;
    event.preventDefault();
    previous = scaleOf(event) ?? 1;
  };
  const step = (event: Event) => {
    const takes = taken ?? handlers.accepts(event);
    if (event.type === "gestureend") taken = undefined;
    if (!takes) return;
    event.preventDefault();
    const scale = scaleOf(event);
    if (scale === undefined) return;
    const factor = scale / previous;
    previous = scale;
    if (factor !== 1) handlers.zoom(factor, event);
  };
  const options = { passive: false };
  target.addEventListener("gesturestart", start, options);
  target.addEventListener("gesturechange", step, options);
  target.addEventListener("gestureend", step, options);
  return () => {
    target.removeEventListener("gesturestart", start);
    target.removeEventListener("gesturechange", step);
    target.removeEventListener("gestureend", step);
  };
}

/**
 * Bind Safari's pinch on one canvas element, which zooms about the
 * gesture's point, and every gesture event cancels the page's own zoom.
 * `zoomBy` multiplies the zoom about a canvas point, `local` maps a page
 * point to the canvas, and `pointerPinch` tells whether the canvas's
 * pointers already zoom a pinch. A touch pinch that the pointers already
 * zoom only cancels the page's zoom, so the zoom does not double. The
 * returned function removes the listeners.
 */
export function bindGesturePinch(
  canvas: HTMLElement,
  zoomBy: (factor: number, point: CanvasPoint) => void,
  local: (point: { x: number; y: number }) => CanvasPoint,
  pointerPinch: () => boolean,
): () => void {
  const point = (event: Event): CanvasPoint => {
    const { clientX, clientY } = event as GestureFields;
    return typeof clientX === "number" && typeof clientY === "number"
      ? local({ x: clientX, y: clientY })
      : { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
  };
  return bindGestureScale(canvas, {
    accepts: () => true,
    zoom: (factor, event) => {
      if (!pointerPinch()) zoomBy(factor, point(event));
    },
  });
}
