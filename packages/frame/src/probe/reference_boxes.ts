import { elementMethods, propertyOf, windowOf } from "../dom_methods.js";
import type { PageElement, PageNode } from "../page_types.js";

import { inlineBox } from "./containing_blocks.js";
import { edges, type Edges } from "./edges.js";

export type BoxScale = readonly [x: number, y: number];

export const boundsOf = (element: PageElement): DOMRect =>
  elementMethods(windowOf(element)).getBoundingClientRect.call(element);

export const rectsOf = (element: PageElement): DOMRectList =>
  elementMethods(windowOf(element)).getClientRects.call(element);

/** The factors from an element's own pixels to viewport pixels. */
export function boxScale(element: PageElement, rect: DOMRect): BoxScale {
  const factor = (size: number, own: unknown) =>
    typeof own === "number" && own > 0 ? size / own : 1;
  const own = element as PageNode<HTMLElement>;
  return [
    factor(rect.width, propertyOf(own, "offsetWidth")),
    factor(rect.height, propertyOf(own, "offsetHeight")),
  ];
}

/** The viewport edges of the box that CSS names, or of the border box. */
export function boxEdges(
  element: PageElement,
  style: CSSStyleDeclaration,
  name = "border-box",
): Edges {
  const bounds = boundsOf(element);
  const scale = boxScale(element, bounds);
  // The boxes of a wrapped inline start from its first line.
  const rect = (inlineBox(element, style) && rectsOf(element)[0]) || bounds;
  const width = (property: string) =>
    parseFloat(style.getPropertyValue(property)) || 0;
  return edges(rect).map((edge, axis) => {
    const side = ["left", "top", "right", "bottom"][axis]!;
    let inset = 0;
    if (name === "margin-box") inset = -width(`margin-${side}`);
    if (/padding|content|fill/.test(name))
      inset = width(`border-${side}-width`);
    if (/content|fill/.test(name)) inset += width(`padding-${side}`);
    return edge + (axis < 2 ? inset : -inset) * scale[axis % 2]!;
  }) as Edges;
}
