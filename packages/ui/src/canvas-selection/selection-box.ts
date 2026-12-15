/**
 * The box of a mark on a canvas frame, which the selection and the hover
 * outline share: a box in the CSS pixels of the frame's document, which the
 * frame's scale places, so the mark follows each pan and zoom without a
 * render.
 */

import type { CSSProperties } from "react";

/** A box in the CSS pixels of the frame's document, from its origin. */
export interface CanvasSelectionBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The custom properties that place a mark at its box. */
export function selectionPlace(box: CanvasSelectionBox): CSSProperties {
  return {
    "--mbk-selection-x": box.x,
    "--mbk-selection-y": box.y,
    "--mbk-selection-width": box.width,
    "--mbk-selection-height": box.height,
  } as CSSProperties;
}
