import type { Viewport } from "@mokly/mokly";
import { readingSize, sectionExtent } from "@mokly/ui/canvas-section";
import { fitView } from "@mokly/ui/canvas-stage";
import type { CanvasRect, CanvasView } from "@mokly/ui/canvas-stage";

import { frameSizes } from "./published-frames";
import type { ScreenFrame } from "./published-frames";
import { agentTabWidth } from "./published-panel";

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
 * or the Agent tab's width while that tab shows, its 8px margin and an 8px
 * gap, as the Canvas layout's end inset leaves it. Mokly's desktop frame is
 * wider than the package's 73.75rem panel step, where both panels narrow by
 * 28px, so the narrower widths take no room here.
 */
const panelRooms = { inspect: 312 + 16, agent: agentTabWidth + 16 } as const;

/** Which width the right panel takes: Inspect's and Changes', or the Agent tab's. */
export type PanelWidth = keyof typeof panelRooms;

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
 * over the canvas, so its width takes no room there.
 */
function stage(viewport: Viewport, panel: PanelWidth): CanvasRect {
  return viewport === "desktop"
    ? {
        left: catalogueRoom,
        top: 0,
        width: frameSizes.desktop.width - catalogueRoom - panelRooms[panel],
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
 * `frames` on the stage of its viewport's document. A larger document keeps
 * the same view, with the section at the stage's start.
 */
export function canvasView(
  viewport: Viewport,
  frames: readonly ScreenFrame[],
  panel: PanelWidth,
): CanvasView {
  const compact = viewport === "mobile";
  const room = stage(viewport, panel);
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
