import type { Viewport } from "@mokly/mokly";
import { sectionPadding } from "@mokly/ui/canvas-section";
import type { CanvasView } from "@mokly/ui/canvas-stage";

import type { SamplePart, ThreadPart } from "../../../fixtures/comments";

import { barHeight, canvasStage, canvasView } from "./published-canvas";
import { frameSizes, pickedFrame, screenFrames } from "./published-frames";
import type { ScreenFrame } from "./published-frames";

/**
 * Where the comments drawings place a pin: the part's box over the viewer
 * root, in pixels, as a host marker's rect is, from the canvas's view and
 * the sample screen's layout. The viewer measures these boxes in the app; a
 * static drawing computes them, and `viewer.spec.ts` checks each pin against
 * the drawn part in Chromium.
 */

/**
 * The frames that the stage of a comments drawing shows. A desktop shows
 * every view, or, where the reader's Frames filter hides a viewport, the
 * views of the other one in the first column. A phone shows one frame, and
 * its reader's frame picker holds Mobile · Light in both schemes, the view
 * where the threads on the phone's parts started.
 */
export interface CommentsStage {
  viewport: Viewport;
  frames: readonly ScreenFrame[];
}

/** The stage of a drawing, with the viewport that its Frames filter hides. */
export function commentsStage(
  viewport: Viewport,
  hidden?: Viewport,
): CommentsStage {
  if (viewport === "mobile")
    return { viewport, frames: [pickedFrame("light")] };
  const frames =
    hidden === undefined
      ? screenFrames
      : screenFrames
          .filter((frame) => frame.viewport !== hidden)
          .map((frame) => ({ ...frame, column: 0 }));
  return { viewport, frames };
}

/** Whether the stage shows the view where a part's thread started. */
export function viewShown(stage: CommentsStage, part: ThreadPart): boolean {
  return (
    part.kind === "screen" ||
    stage.frames.some((frame) => frame.key === part.frame)
  );
}

/**
 * The gaps between the columns and the rows of a screen's section on a wide
 * canvas, as `@mokly/ui` lays out a screen's frames.
 */
const sectionGaps = { column: 44, row: 48 } as const;

/**
 * The compact layout's section, which draws no box and no head, keeps only
 * the room of its frame's label above the frame.
 */
const compactPadding = { left: 0, top: 22 } as const;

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
const partBoxes: Record<Viewport, Record<SamplePart, Box>> = {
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

/**
 * The parts of the mobile frame in a phone's document, whose narrow window
 * gives the hero's heading a smaller size, so the parts under it stand
 * 12px higher.
 */
const phoneParts: Record<SamplePart, Box> = {
  title: { left: 20, top: 73, width: 350, height: 44 },
  action: { left: 20, top: 181, width: 128, height: 32 },
  card: { left: 20, top: 233, width: 350, height: 120 },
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
function frameOffset(stage: CommentsStage, frame: ScreenFrame, zoom: number) {
  const padding =
    stage.viewport === "mobile" ? compactPadding : sectionPadding("screen");
  const { widths, heights } = tracks(stage.frames);
  let left = padding.left;
  for (let column = 0; column < frame.column; column += 1)
    left += (widths[column] ?? 0) * zoom + sectionGaps.column;
  let top = padding.top;
  for (let row = 0; row < frame.row; row += 1)
    top += (heights[row] ?? 0) * zoom + sectionGaps.row;
  return { left, top };
}

/** The frame of the stage that one key names, such as `mobile-light`. */
export function shownFrame(stage: CommentsStage, key: string): ScreenFrame {
  const frame = stage.frames.find((candidate) => candidate.key === key);
  if (frame === undefined) throw new Error("No frame " + key + ".");
  return frame;
}

/** The view that Fit gives the stage's frames under the right panel. */
export function fitStageView(stage: CommentsStage): CanvasView {
  return canvasView(stage.viewport, stage.frames);
}

/**
 * The view that opening a thread moves a desktop stage to: the frame of the
 * thread's view, as large as the stage beside the right panel holds it,
 * centred across the stage and below its label at the stage's top, or
 * below its section's head for a frame of the first row. A phone's stage
 * shows the one frame at Fit already. The app moves the stage with the
 * viewer's `setStageView`, so the host placed it.
 */
export function focusView(stage: CommentsStage, key: string): CanvasView {
  if (stage.viewport === "mobile") return fitStageView(stage);
  const frame = shownFrame(stage, key);
  const room = canvasStage("desktop");
  const size = frameSizes[frame.viewport];
  // A frame in the first row keeps the section's head above its label, so
  // the head does not show cut under the bar.
  const above = frame.row === 0 ? sectionPadding("screen").top : labelRoom;
  const zoom = Math.min(
    1,
    (room.width - 2 * fitMargin) / size.width,
    (room.height - 2 * fitMargin - above) / size.height,
  );
  const offset = frameOffset(stage, frame, zoom);
  return {
    placedBy: "host",
    x: room.left + (room.width - size.width * zoom) / 2 - offset.left,
    y: room.top + fitMargin + above - offset.top,
    zoom,
  };
}

/**
 * A part's box over the viewer root at a view: the canvas starts under the
 * bar at the root's start, and draws the section at its rounded position.
 */
export function partBox(
  stage: CommentsStage,
  view: CanvasView,
  key: string,
  part: SamplePart,
): Box {
  const frame = shownFrame(stage, key);
  const offset = frameOffset(stage, frame, view.zoom);
  const box =
    stage.viewport === "mobile"
      ? phoneParts[part]
      : partBoxes[frame.viewport][part];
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
