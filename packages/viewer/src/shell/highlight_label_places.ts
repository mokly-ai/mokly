/**
 * The label rule of a highlight, which Highlight components and a host's
 * highlights share, in the drawn pixels of the label layer. A label is as
 * high and as wide as it draws. Its place ends 3px above the top edge of the
 * first box of its copy, at that box's left edge, so a label that draws 19px
 * high stands 22px above the box. An instance has one label, at the copy
 * whose box places it: the first range of its key that has a box, which
 * can be a later copy. Where the place above overlaps a box of another
 * highlighted instance of the same frame, the label moves 3px below the
 * smallest rectangle that holds the boxes of its copy, at that rectangle's
 * left edge, and it stays there also where a box below would hide it. Only
 * those boxes move a label: the dimmed page, the frame's edges, the
 * selection's tags, and the other labels do not. The test compares the
 * label at its own size, which stays the same at every zoom, with the boxes
 * at the canvas's zoom. No clamp holds a label at the top edge of its
 * layer, so a label whose place lies beyond that edge leaves the view with
 * its box.
 */

import type { Box, InstanceBoundary } from "@mokly/frame";

/** The gap between a label and its copy, above it or moved below it. */
const LABEL_GAP = 3;

/** The drawn size of a label, in CSS pixels. */
export interface LabelSize {
  width: number;
  height: number;
}

/**
 * The size of a label that has not drawn yet. Its height is the height at
 * which the package's stylesheet draws a label: a 13px line with 3px above
 * and below. Its width is the 7px padding on each side, the narrowest that a
 * label draws. A test that finds an overlap at this width also finds it at
 * the drawn width, which then replaces it, so the guessed width never keeps
 * a label from a place it needs.
 */
export const LABEL_GUESS: LabelSize = { width: 14, height: 19 };

/**
 * A rectangle in drawn CSS pixels, from the top-left corner of a label layer
 * or of the viewport.
 */
export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Whether two areas overlap. Areas that only touch do not. */
export function overlaps(a: Area, b: Area): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

/** The smallest rectangle that holds every area of a non-empty list. */
function enclosing(areas: readonly [Area, ...Area[]]): Area {
  return {
    left: Math.min(...areas.map((area) => area.left)),
    top: Math.min(...areas.map((area) => area.top)),
    right: Math.max(...areas.map((area) => area.right)),
    bottom: Math.max(...areas.map((area) => area.bottom)),
  };
}

/** Where a frame's document stands in a label layer, and at which scale. */
export interface FrameDrawing {
  left: number;
  top: number;
  scaleX: number;
  scaleY: number;
}

/**
 * The drawing of a frame that shows, in a layer whose top-left corner
 * stands at `origin` in the viewport, or at the viewport's own corner.
 */
export function frameDrawing(
  frame: HTMLIFrameElement,
  origin: Pick<DOMRect, "left" | "top"> = { left: 0, top: 0 },
): FrameDrawing | undefined {
  if (
    !frame.getClientRects().length ||
    !frame.offsetWidth ||
    !frame.offsetHeight
  )
    return undefined;
  const rectangle = frame.getBoundingClientRect();
  const scaleX = rectangle.width / frame.offsetWidth;
  const scaleY = rectangle.height / frame.offsetHeight;
  return {
    left: rectangle.left + frame.clientLeft * scaleX - origin.left,
    top: rectangle.top + frame.clientTop * scaleY - origin.top,
    scaleX,
    scaleY,
  };
}

/** The drawn area of a box of the frame's document. */
export function drawnArea(drawing: FrameDrawing, box: Box): Area {
  const left = drawing.left + box.x * drawing.scaleX;
  const top = drawing.top + box.y * drawing.scaleY;
  return {
    left,
    top,
    right: left + box.width * drawing.scaleX,
    bottom: top + box.height * drawing.scaleY,
  };
}

/** One highlighted instance of a frame: its ranges, with their drawn areas. */
export interface HighlightedInstance {
  key: string;
  ranges: readonly { id: string; areas: readonly Area[] }[];
}

/**
 * The highlighted instances of one frame, in the order of `keys`: each key
 * that the frame's boundary list holds.
 */
export function highlightedInstances(
  drawing: FrameDrawing,
  boundaries: readonly InstanceBoundary[],
  keys: readonly string[],
): HighlightedInstance[] {
  return keys.flatMap((key) => {
    const boundary = boundaries.find((item) => item.key === key);
    if (!boundary) return [];
    const ranges = boundary.ranges.map(({ id, boxes }) => ({
      id,
      areas: boxes.map((box) => drawnArea(drawing, box)),
    }));
    return [{ key, ranges }];
  });
}

/** Where a label stands, in the drawn pixels of its layer. */
export interface LabelPlace {
  /** The range id of the copy whose box places the label. */
  copy: string;
  /** The drawn area of that copy's first box. */
  first: Area;
  left: number;
  top: number;
}

/**
 * The place of an instance's label among the highlighted instances of its
 * frame, for a label of the size; none while no copy of the instance shows
 * a box.
 */
export function placeLabel(
  instance: HighlightedInstance,
  frame: readonly HighlightedInstance[],
  size: LabelSize,
): LabelPlace | undefined {
  const copy = instance.ranges.find((range) => range.areas.length > 0);
  const [first, ...rest] = copy?.areas ?? [];
  if (!copy || !first) return undefined;
  const above = labelArea(
    { left: first.left, top: first.top - LABEL_GAP - size.height },
    size,
  );
  const covered = frame.some(
    (other) =>
      other.key !== instance.key &&
      other.ranges.some((range) =>
        range.areas.some((area) => overlaps(above, area)),
      ),
  );
  if (!covered)
    return { copy: copy.id, first, left: above.left, top: above.top };
  const all = enclosing([first, ...rest]);
  return { copy: copy.id, first, left: all.left, top: all.bottom + LABEL_GAP };
}

/** The drawn area of a label of the size at its place. */
export function labelArea(
  place: { left: number; top: number },
  size: LabelSize,
): Area {
  return {
    left: place.left,
    top: place.top,
    right: place.left + size.width,
    bottom: place.top + size.height,
  };
}
