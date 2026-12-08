/**
 * The zoom input over the shell's chrome: ⌘ or Ctrl with the wheel, a
 * trackpad pinch, which arrives as a wheel event with Ctrl, and Safari's
 * gesture events over the panels, the top bar and every other part of the
 * shell outside the canvas. The browser would zoom the whole page for this
 * input, which never helps a reader of the canvas, so the input zooms the
 * canvas instead. The canvas's own gestures take the input over the canvas,
 * and a frame's document forwards its own, so this listener leaves both.
 */

import { wheelPixels, wheelZoom } from "@mokly/ui/canvas-stage";

/** The fields of WebKit's `GestureEvent` that the zoom reads. */
interface GestureFields {
  scale?: unknown;
}

/** A gesture event's scale, when it is a positive, finite number. */
function scaleOf(event: Event): number | undefined {
  const { scale } = event as GestureFields;
  return typeof scale === "number" && Number.isFinite(scale) && scale > 0
    ? scale
    : undefined;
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

/**
 * Bind the zoom input of the chrome on `target`, such as the document of a
 * standalone shell or the root of an embedded one. Input over the canvas,
 * input that another listener took, and input while the canvas does not show
 * keep their default. The returned function removes every listener.
 */
export function bindChromeZoom(
  target: EventTarget,
  zoom: ChromeZoomTarget,
): () => void {
  let previous = 1;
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
  const start = (event: Event) => {
    if (!takes(event)) return;
    event.preventDefault();
    previous = scaleOf(event) ?? 1;
  };
  const step = (event: Event) => {
    if (!takes(event)) return;
    event.preventDefault();
    const scale = scaleOf(event);
    if (scale === undefined) return;
    const factor = scale / previous;
    previous = scale;
    if (factor !== 1) zoom.zoomBy(factor);
  };

  const options = { passive: false };
  target.addEventListener("wheel", wheel, options);
  target.addEventListener("gesturestart", start, options);
  target.addEventListener("gesturechange", step, options);
  target.addEventListener("gestureend", step, options);
  return () => {
    target.removeEventListener("wheel", wheel);
    target.removeEventListener("gesturestart", start);
    target.removeEventListener("gesturechange", step);
    target.removeEventListener("gestureend", step);
  };
}
