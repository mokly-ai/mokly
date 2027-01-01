import { elementMethods, windowOf } from "../dom_methods.js";
import type { PageElement } from "../page_types.js";

import type { Edges } from "./edges.js";

export type Size = readonly [width: number, height: number];

export const boundsOf = (element: PageElement): DOMRect =>
  elementMethods(windowOf(element)).getBoundingClientRect.call(element);

export const rectsOf = (element: PageElement): DOMRectList =>
  elementMethods(windowOf(element)).getClientRects.call(element);

/**
 * The edges of the box that CSS names, or of the border box, in the own pixels
 * of an element whose border box has this size.
 */
export function boxEdges(
  style: CSSStyleDeclaration,
  size: Size,
  name = "border-box",
): Edges {
  const width = (property: string) =>
    parseFloat(style.getPropertyValue(property)) || 0;
  return [0, 0, ...size].map((edge, axis) => {
    const side = ["left", "top", "right", "bottom"][axis]!;
    let inset = 0;
    if (name === "margin-box") inset = -width(`margin-${side}`);
    if (/padding|content|fill/.test(name))
      inset = width(`border-${side}-width`);
    if (/content|fill/.test(name)) inset += width(`padding-${side}`);
    return edge + (axis < 2 ? inset : -inset);
  }) as Edges;
}
