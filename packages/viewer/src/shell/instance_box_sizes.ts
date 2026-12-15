/**
 * The box of a selected instance, and of an element, from its frame's
 * boundary list, the smallest rectangle that holds a list of boxes, and the
 * rounded sizes of a box model, in the frame's CSS pixels.
 */

import type {
  Box,
  BoxSides,
  ElementBoundary,
  InstanceBoundary,
  InstanceBoxModel,
} from "@mokly/frame";

export interface InstanceBoxSizes {
  width: number;
  height: number;
  padding: BoxSides;
  contentWidth: number;
  contentHeight: number;
}

/**
 * The smallest rectangle that holds the boxes of one instance, or of its
 * range `copy`, if it has any.
 */
export function boundaryBox(
  boundaries: readonly InstanceBoundary[],
  key: string,
  copy?: string,
): Box | undefined {
  return smallestBox(
    boundaries
      .filter((boundary) => boundary.key === key)
      .flatMap((boundary) =>
        boundary.ranges.flatMap((range) =>
          copy === undefined || range.id === copy ? range.boxes : [],
        ),
      ),
  );
}

/**
 * The smallest rectangle that holds the boxes of the element numbered
 * `element`, if it has any.
 */
export function elementBoundaryBox(
  boundaries: readonly ElementBoundary[],
  element: number,
): Box | undefined {
  return smallestBox(
    boundaries.flatMap((boundary) =>
      boundary.element === element ? boundary.boxes : [],
    ),
  );
}

/** The smallest rectangle that holds `boxes`, if there are any. */
export function smallestBox(boxes: readonly Box[]): Box | undefined {
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Derive shown lengths from unrounded CSS pixels. */
export function instanceBoxSizes({
  box,
  border,
  padding,
}: InstanceBoxModel): InstanceBoxSizes {
  return {
    width: Math.round(box.width),
    height: Math.round(box.height),
    padding: {
      top: Math.round(padding.top),
      right: Math.round(padding.right),
      bottom: Math.round(padding.bottom),
      left: Math.round(padding.left),
    },
    contentWidth: Math.round(
      Math.max(
        0,
        box.width - border.left - border.right - padding.left - padding.right,
      ),
    ),
    contentHeight: Math.round(
      Math.max(
        0,
        box.height - border.top - border.bottom - padding.top - padding.bottom,
      ),
    ),
  };
}
