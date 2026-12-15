/**
 * The `hover` events of a canvas frame and the boxes of its elements, for the
 * tests of the hover outline.
 */

import type { Box, ElementBoundary } from "@mokly/frame";

/** The box of the whole page. */
export const WHOLE: Box = { x: 0, y: 0, width: 300, height: 200 };

/** The elements' boxes: two boxes each, whose smallest rectangle is known. */
export function elementBoxes(elements: readonly number[]): ElementBoundary[] {
  return elements.map((element) => ({
    element,
    boxes: [
      { x: element, y: 10, width: 10, height: 5 },
      { x: element + 5, y: 12, width: 10, height: 8 },
    ],
  }));
}

/** The smallest rectangle of an element's boxes in `elementBoxes`. */
export const elementBox = (element: number): Box => ({
  x: element,
  y: 10,
  width: 15,
  height: 10,
});

/**
 * A frame's `hover` event over the component `key` and the element, with the
 * boxes of that component; a hover exit names neither.
 */
export const hover = (
  key: string | null,
  element?: number,
  boxes = [WHOLE],
) => ({
  type: "hover" as const,
  key,
  boxes: key === null ? [] : boxes,
  ...(element === undefined ? {} : { element }),
});
