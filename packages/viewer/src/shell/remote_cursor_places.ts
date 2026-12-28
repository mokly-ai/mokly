/**
 * Where the reader's stage draws the pointers of other readers. A pointer
 * names a frame and a point of that frame's document. Over the frame, the
 * point less the reader's own scroll of that frame stands on the frame, and
 * the pointer hides while that point falls outside the part of the document
 * that the frame shows. Beside the frame, the point maps the same way, held
 * inside the frame's area, and the offset follows in screen pixels. Each
 * part of it is shortened to the gap between the frame and the next frame on
 * that side, and then the whole offset to its path before another frame, so
 * the tip stands on no other frame. A pointer whose tip falls outside the
 * stage hides.
 */

import type { CanvasCursorPlace } from "@mokly/ui/canvas-cursor";
import type { CanvasRect } from "@mokly/ui/canvas-stage";

import type { RemoteCursor } from "../host/presence.js";

import {
  drawnOrigin,
  frameAreas,
  sameFrameRef,
  type FrameArea,
  type Point,
  type StageLayout,
} from "./canvas_stage_geometry.js";
import type { ParticipatingArea } from "./canvas_stage_pointer.js";

/** The room on each side of a frame before the next frame on that side. */
interface FrameGaps {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Whether two spans of one axis overlap. */
function overlaps(start: number, length: number, from: number, size: number) {
  return start < from + size && from < start + length;
}

/**
 * The gaps around a frame in screen pixels: on each side, the distance to
 * the nearest frame that faces it there, or no limit without one. A frame
 * never faces itself, because its own edges lie on no side of it.
 */
function frameGaps(area: CanvasRect, areas: readonly CanvasRect[]): FrameGaps {
  const gaps = {
    bottom: Infinity,
    left: Infinity,
    right: Infinity,
    top: Infinity,
  };
  const right = area.left + area.width;
  const bottom = area.top + area.height;
  for (const other of areas) {
    if (overlaps(other.top, other.height, area.top, area.height)) {
      if (other.left >= right)
        gaps.right = Math.min(gaps.right, other.left - right);
      const end = other.left + other.width;
      if (end <= area.left) gaps.left = Math.min(gaps.left, area.left - end);
    }
    if (overlaps(other.left, other.width, area.left, area.width)) {
      if (other.top >= bottom)
        gaps.bottom = Math.min(gaps.bottom, other.top - bottom);
      const end = other.top + other.height;
      if (end <= area.top) gaps.top = Math.min(gaps.top, area.top - end);
    }
  }
  return gaps;
}

/** The shares of a path along one axis at which it enters and leaves a span. */
function crossing(from: number, move: number, low: number, high: number) {
  if (move === 0)
    return from > low && from < high
      ? { enter: -Infinity, leave: Infinity }
      : { enter: Infinity, leave: -Infinity };
  const first = (low - from) / move;
  const second = (high - from) / move;
  return { enter: Math.min(first, second), leave: Math.max(first, second) };
}

/**
 * The share of a pointer's offset before its path enters another frame, or 1.
 * A path that only touches an edge enters nothing. A frame that takes no part
 * stops only an offset that ends on it: a sender anchors past such a frame,
 * so an offset that passes it can stand at the sender's own point.
 */
function freeShare(
  from: Point,
  offset: Point,
  area: ParticipatingArea,
  areas: readonly FrameArea[],
  participating: readonly ParticipatingArea[],
): number {
  let free = 1;
  for (const other of areas) {
    if (other.frame === area.frame) continue;
    const { left, top, width, height } = other;
    const x = crossing(from.x, offset.x, left, left + width);
    const y = crossing(from.y, offset.y, top, top + height);
    const enter = Math.max(x.enter, y.enter, 0);
    const leave = Math.min(x.leave, y.leave);
    if (enter >= Math.min(leave, 1)) continue;
    if (leave > 1 || participating.some(({ frame }) => frame === other.frame))
      free = Math.min(free, enter);
  }
  return free;
}

/**
 * The point of a pointer in section coordinates, or undefined while it
 * falls outside the part of the document that its frame shows.
 */
function sectionPoint(
  { pointer }: RemoteCursor,
  area: ParticipatingArea,
  areas: readonly FrameArea[],
  participating: readonly ParticipatingArea[],
  zoom: number,
): Point | undefined {
  const { dx, dy, x, y } = pointer;
  const width = area.width / zoom;
  const height = area.height / zoom;
  const local = { x: x - area.sample.scrollX, y: y - area.sample.scrollY };
  const over = dx === 0 && dy === 0;
  if (
    over &&
    (local.x < 0 || local.y < 0 || local.x > width || local.y > height)
  )
    return undefined;
  const held = {
    x: area.left + clamp(local.x, 0, width) * zoom,
    y: area.top + clamp(local.y, 0, height) * zoom,
  };
  if (over) return held;
  const gaps = frameGaps(area, areas);
  const offset = {
    x: clamp(dx, -gaps.left, gaps.right),
    y: clamp(dy, -gaps.top, gaps.bottom),
  };
  const free = freeShare(held, offset, area, areas, participating);
  return { x: held.x + offset.x * free, y: held.y + offset.y * free };
}

/**
 * The pointers that the stage draws, at their points of the stage: each
 * pointer whose frame the stage shows and takes part, in the order given.
 */
export function remoteCursorPlaces(
  cursors: readonly RemoteCursor[],
  layout: StageLayout,
  participating: readonly ParticipatingArea[],
): CanvasCursorPlace[] {
  const { room, view } = layout;
  const areas = frameAreas(layout, view.zoom);
  const origin = drawnOrigin(view);
  return cursors.flatMap((cursor) => {
    const { id, person, pointer } = cursor;
    const area = participating.find((candidate) =>
      sameFrameRef(candidate.frame, pointer.frame),
    );
    if (!area) return [];
    const at = sectionPoint(cursor, area, areas, participating, view.zoom);
    if (!at) return [];
    const x = origin.x + at.x - room.left;
    const y = origin.y + at.y - room.top;
    if (x < 0 || y < 0 || x > room.width || y > room.height) return [];
    const { color, kind, name } = person;
    return [{ id, person: { color, kind, name }, x, y }];
  });
}
