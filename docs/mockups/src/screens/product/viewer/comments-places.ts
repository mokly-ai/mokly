import { sectionPadding } from "@mokly/ui/canvas-section";
import type { CanvasView } from "@mokly/ui/canvas-stage";

import type { SamplePart } from "../../../fixtures/comments";

import { barHeight, canvasStage, canvasView } from "./published-canvas";
import { frameSizes, screenFrames } from "./published-frames";
import type { ScreenFrame } from "./published-frames";

/**
 * Where the comments drawings place a pin: the part's box over the viewer
 * root, in pixels, as a host marker's rect is, from the canvas's view and
 * the sample screen's layout. The viewer measures these boxes in the app; a
 * static drawing computes them, and `viewer.spec.ts` checks each pin against
 * the drawn part in Chromium.
 */

/** The comments panel's width beside a desktop canvas, in pixels. */
export const commentsWidth = 320;

/**
 * The gaps between the columns and the rows of a screen's section on a wide
 * canvas, as `@mokly/ui` lays out a screen's frames.
 */
const sectionGaps = { column: 44, row: 48 } as const;

/** Room for a frame's label above it, as a section draws it. */
const labelRoom = 22;

/** Fit's margin at each edge of the stage. */
const fitMargin = 16;

/** A box in pixels. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The nominal box of each part of the sample screen in a frame of each
 * viewport, as `viewer-depiction.css` lays the sample out: its padding, its
 * bar, the hero's heading, two lines and action, and the cards under it.
 */
const partBoxes: Record<"desktop" | "mobile", Record<SamplePart, Box>> = {
  desktop: {
    title: { left: 32, top: 81, width: 512, height: 56 },
    action: { left: 32, top: 201, width: 128, height: 32 },
    card: { left: 32, top: 257, width: (1280 - 64 - 32) / 3, height: 120 },
  },
  mobile: {
    title: { left: 20, top: 73, width: 350, height: 56 },
    action: { left: 20, top: 193, width: 128, height: 32 },
    card: { left: 20, top: 245, width: 350, height: 120 },
  },
};

/** The section's column widths and row heights, as its grid lays them out. */
function tracks(frames: readonly ScreenFrame[]) {
  const widths: number[] = [];
  const heights: number[] = [];
  for (const { column, row, viewport } of frames) {
    const size = frameSizes[viewport];
    widths[column] = Math.max(widths[column] ?? 0, size.width);
    heights[row] = Math.max(heights[row] ?? 0, size.height);
  }
  return { widths, heights };
}

/**
 * Where a frame's nominal top left sits from the section's top left, at a
 * zoom: the padding, then each column or row before it and its gap.
 */
function frameOffset(frame: ScreenFrame, zoom: number) {
  const padding = sectionPadding("screen");
  const { widths, heights } = tracks(screenFrames);
  let left = padding.left;
  for (let column = 0; column < frame.column; column += 1)
    left += (widths[column] ?? 0) * zoom + sectionGaps.column;
  let top = padding.top;
  for (let row = 0; row < frame.row; row += 1)
    top += (heights[row] ?? 0) * zoom + sectionGaps.row;
  return { left, top };
}

/** The frame of the wide canvas that one key names, such as `mobile-light`. */
export function frameByKey(key: string): ScreenFrame {
  const frame = screenFrames.find((candidate) => candidate.key === key);
  if (frame === undefined) throw new Error("No frame " + key + ".");
  return frame;
}

/** The view that Fit gives the wide canvas beside the comments panel. */
export function commentsFitView(): CanvasView {
  return canvasView("desktop", screenFrames, commentsWidth);
}

/**
 * The view that opening a thread moves the stage to: the frame of the
 * thread's view, as large as the stage beside the comments panel holds it,
 * centred across the stage and below its label at the stage's top, or
 * below its section's head for a frame of the first row. The app
 * moves the stage with the viewer's `setStageView`, so the host placed it.
 */
export function focusView(frame: ScreenFrame): CanvasView {
  const stage = canvasStage("desktop", commentsWidth);
  const size = frameSizes[frame.viewport];
  // A frame in the first row keeps the section's head above its label, so
  // the head does not show cut under the bar.
  const room = frame.row === 0 ? sectionPadding("screen").top : labelRoom;
  const zoom = Math.min(
    1,
    (stage.width - 2 * fitMargin) / size.width,
    (stage.height - 2 * fitMargin - room) / size.height,
  );
  const offset = frameOffset(frame, zoom);
  return {
    placedBy: "host",
    x: stage.left + (stage.width - size.width * zoom) / 2 - offset.left,
    y: stage.top + fitMargin + room - offset.top,
    zoom,
  };
}

/**
 * A part's box over the viewer root at a view: the canvas starts under the
 * bar at the root's start, and draws the section at its rounded position.
 */
export function partBox(
  view: CanvasView,
  frame: ScreenFrame,
  part: SamplePart,
): Box {
  const offset = frameOffset(frame, view.zoom);
  const box = partBoxes[frame.viewport][part];
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    left: round(Math.round(view.x) + offset.left + box.left * view.zoom),
    top: round(
      barHeight + Math.round(view.y) + offset.top + box.top * view.zoom,
    ),
    width: round(box.width * view.zoom),
    height: round(box.height * view.zoom),
  };
}
