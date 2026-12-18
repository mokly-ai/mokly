import type { Viewport } from "@mokly/mokly";
import { readingSize, sectionExtent } from "@mokly/ui/canvas-section";
import { fitView } from "@mokly/ui/canvas-stage";
import type { CanvasRect, CanvasView } from "@mokly/ui/canvas-stage";

import { frameSizes } from "./published-frames";
import type { ScreenFrame } from "./published-frames";

/** The top bar above the canvas. */
export const barHeight = 48;

/**
 * The room that the floating catalogue takes at a desktop canvas's start: its
 * starting width of 252px, its 8px margin and an 8px gap, as the Canvas
 * layout's start inset leaves it.
 */
const catalogueRoom = 268;

/**
 * The room that the right panel takes at a desktop canvas's end on every
 * tab: its 312px, its 8px margin and an 8px gap, as the Canvas layout's end
 * inset leaves it. Mokly's desktop frame is wider than the package's
 * 73.75rem panel step, where the panel narrows by 28px, so the narrower
 * width takes no room here.
 */
const panelRoom = 312 + 16;

/** The zoom pill's room at a desktop stage's bottom: 12px and the 36px pill. */
const pillRoom = 48;

/**
 * The compact layout's entry bar over the canvas's top, and the dock's room
 * at its bottom, as the Canvas layout's insets leave them.
 */
const entryBarHeight = 52;
const dockRoom = 76;

/**
 * The stage of each drawing's canvas, where Fit places the section, in a
 * document of Mokly's canvas frame of its viewport, which has the size of
 * the drawn frame of that viewport: the canvas less the panels, the bars and
 * the floating controls around the frames. A phone's right panel is a sheet
 * over the canvas, so its width takes no room there. `side` is the width of
 * the host's side panel beside the canvas, such as the comments panel on
 * desktop, which the canvas gives up.
 */
export function canvasStage(viewport: Viewport, side = 0): CanvasRect {
  return viewport === "desktop"
    ? {
        left: catalogueRoom,
        top: 0,
        width: frameSizes.desktop.width - catalogueRoom - panelRoom - side,
        height: frameSizes.desktop.height - barHeight - pillRoom,
      }
    : {
        left: 0,
        top: entryBarHeight,
        width: frameSizes.mobile.width,
        height:
          frameSizes.mobile.height - barHeight - entryBarHeight - dockRoom,
      };
}

/**
 * The view that the drawing's canvas keeps, because a static document cannot
 * measure its stage: the view that the package's Fit gives the section of
 * `frames` on the stage of its viewport's document, beside a side panel of
 * width `side`. A larger document keeps the same view, with the section at
 * the stage's start.
 */
export function canvasView(
  viewport: Viewport,
  frames: readonly ScreenFrame[],
  side = 0,
): CanvasView {
  const compact = viewport === "mobile";
  const room = canvasStage(viewport, side);
  const cells = frames.map(({ column, row, viewport: size }) => ({
    column,
    row,
    ...frameSizes[size],
  }));
  return fitView(
    sectionExtent("screen", cells, readingSize(room, compact), compact),
    room,
    compact ? "start" : "centre",
  );
}
