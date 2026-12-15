/**
 * Where the reader's stage draws the pointers of other readers. A pointer
 * names a frame and a point of that frame's document. Over the frame, the
 * point less the reader's own scroll of that frame stands on the frame, and
 * the pointer hides while that point falls outside the part of the document
 * that the frame shows. Beside the frame, the point maps the same way, held
 * inside the frame's area, and the offset follows in screen pixels, each
 * part shortened to the gap between the frame and the next frame on that
 * side. A pointer whose tip falls outside the stage hides.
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

/**
 * The point of a pointer in section coordinates, or undefined while it
 * falls outside the part of the document that its frame shows.
 */
function sectionPoint(
  cursor: RemoteCursor,
  area: ParticipatingArea,
  areas: readonly FrameArea[],
  zoom: number,
): Point | undefined {
  const { dx, dy, x, y } = cursor.pointer;
  const width = area.width / zoom;
  const height = area.height / zoom;
  const local = { x: x - area.sample.scrollX, y: y - area.sample.scrollY };
  const over = dx === 0 && dy === 0;
  if (
    over &&
    (local.x < 0 || local.y < 0 || local.x > width || local.y > height)
  )
    return undefined;
  const held = { x: clamp(local.x, 0, width), y: clamp(local.y, 0, height) };
  const gaps = over ? undefined : frameGaps(area, areas);
  return {
    x:
      area.left +
      held.x * zoom +
      (gaps ? clamp(dx, -gaps.left, gaps.right) : 0),
    y:
      area.top + held.y * zoom + (gaps ? clamp(dy, -gaps.top, gaps.bottom) : 0),
  };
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
  return cursors.flatMap(({ id, person, pointer }) => {
    const area = participating.find((candidate) =>
      sameFrameRef(candidate.frame, pointer.frame),
    );
    if (!area) return [];
    const at = sectionPoint({ id, person, pointer }, area, areas, view.zoom);
    if (!at) return [];
    const x = origin.x + at.x - room.left;
    const y = origin.y + at.y - room.top;
    if (x < 0 || y < 0 || x > room.width || y > room.height) return [];
    const { color, kind, name } = person;
    return [{ id, person: { color, kind, name }, x, y }];
  });
}
