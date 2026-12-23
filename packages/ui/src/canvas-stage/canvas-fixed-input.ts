/**
 * The input of a canvas that holds its section fixed, such as a Markdown
 * document's: the wheel anywhere over the canvas scrolls the document, and
 * nothing pans or zooms. ⌘ or Ctrl with the wheel, a trackpad pinch and
 * Safari's gesture events keep the page from zooming, as they do on a canvas
 * that zooms, and change nothing.
 */

import { bindGestureScale } from "./canvas-gesture-pinch.js";
import { wheelPixels } from "./canvas-gestures.js";

/**
 * Bind the wheel of one fixed canvas. `scroll` receives each vertical
 * distance in CSS pixels. The returned function removes every listener.
 */
export function bindFixedCanvas(
  canvas: HTMLElement,
  scroll: (deltaY: number) => void,
): () => void {
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) return;
    const deltaY = wheelPixels(
      event.deltaY,
      event.deltaMode,
      canvas.clientHeight,
    );
    if (deltaY !== 0) scroll(deltaY);
  };
  canvas.addEventListener("wheel", wheel, { passive: false });
  const unbindPinch = bindGestureScale(canvas, {
    accepts: () => true,
    zoom: () => undefined,
  });
  return () => {
    unbindPinch();
    canvas.removeEventListener("wheel", wheel);
  };
}
