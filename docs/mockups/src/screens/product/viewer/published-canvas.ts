import type { Viewport } from "@mokly/mokly";
import { readingSize, sectionExtent } from "@mokly/ui/canvas-section";
import { fitView } from "@mokly/ui/canvas-stage";
import type { CanvasRect, CanvasView } from "@mokly/ui/canvas-stage";

import { frameSizes } from "./published-frames";
import type { ScreenFrame } from "./published-frames";

/** The top bar above the canvas. */
const barHeight = 48;

/**
 * The room that the floating catalogue takes at a desktop canvas's start: its
 * starting width of 252px, its 8px margin and an 8px gap, as the Canvas
 * layout's start inset leaves it.
 */
const catalogueRoom = 268;

/**
 * The room that the right panel takes at a desktop canvas's end: its 312px,
 * its 8px margin and an 8px gap, as the Canvas layout's end inset leaves it.
 */
const panelRoom = 328;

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
 * the floating controls around the frames.
 */
const stages: Readonly<Record<Viewport, CanvasRect>> = {
  desktop: {
    left: catalogueRoom,
    top: 0,
    width: frameSizes.desktop.width - catalogueRoom - panelRoom,
    height: frameSizes.desktop.height - barHeight - pillRoom,
  },
  mobile: {
    left: 0,
    top: entryBarHeight,
    width: frameSizes.mobile.width,
    height: frameSizes.mobile.height - barHeight - entryBarHeight - dockRoom,
  },
};

/**
 * The view that the drawing's canvas keeps, because a static document cannot
 * measure its stage: the view that the package's Fit gives the section of
 * `frames` on the stage of its viewport's document. A larger document keeps
 * the same view, with the section at the stage's start. `sideRoom` is the
 * width that a panel in the viewer's `sidePanel` slot takes beside a desktop
 * stage, which leaves the canvas that much narrower.
 */
export function canvasView(
  viewport: Viewport,
  frames: readonly ScreenFrame[],
  sideRoom = 0,
): CanvasView {
  const compact = viewport === "mobile";
  const stage = compact
    ? stages.mobile
    : { ...stages.desktop, width: stages.desktop.width - sideRoom };
  const cells = frames.map(({ column, row, viewport: size }) => ({
    column,
    row,
    ...frameSizes[size],
  }));
  return fitView(
    sectionExtent("screen", cells, readingSize(stage, compact), compact),
    stage,
    compact ? "start" : "centre",
  );
}

/**
 * The view of a desktop canvas zoomed in on the first frame's top, as a
 * member zooms in to pick a small element on it: at 60%, the smallest zoom
 * at which the canvas shows a selection's tags, with the section at the
 * stage's start, past the floating catalogue. The frames beyond the stage
 * stay on the canvas, out of view.
 */
export function pickView(): CanvasView {
  return {
    fitted: false,
    x: stages.desktop.left + 16,
    y: stages.desktop.top + 16,
    zoom: 0.6,
  };
}
