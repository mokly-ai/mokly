/** The client area of a box, and the clip of its overflow. */

import { propertyOf } from "../dom_methods.js";
import type { PageDocument, PageElement } from "../page_types.js";

import {
  boxMap,
  clipAt,
  distances,
  hasOwnSize,
  viewportMap,
  type BoxMap,
  type LinearOf,
} from "./box_maps.js";
import type { Area } from "./clip_areas.js";
import { contained, inlineBox, paintContained } from "./containing_blocks.js";
import type { Edges } from "./edges.js";
import { boxEdges } from "./reference_boxes.js";

export const viewport = (doc: PageDocument): Edges => {
  const root = doc.scrollingElement;
  return root
    ? [0, 0, propertyOf(root, "clientWidth"), propertyOf(root, "clientHeight")]
    : [0, 0, doc.defaultView!.innerWidth, doc.defaultView!.innerHeight];
};

/** The client area in the own pixels of an element, and the map to the viewport. */
export function scrollport(
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
  linearOf: LinearOf,
): { area: Edges; map: BoxMap } | undefined {
  if (element === doc.scrollingElement)
    return { area: viewport(doc), map: viewportMap };

  if (
    style.display === "contents" ||
    style.display === "none" ||
    inlineBox(element, style)
  )
    return undefined;

  if (!hasOwnSize(element)) {
    const map = boxMap(element, style, null);
    return { area: [0, 0, ...map.__size], map };
  }
  const left = propertyOf(element, "clientLeft");
  const top = propertyOf(element, "clientTop");
  return {
    area: [
      left,
      top,
      left + propertyOf(element, "clientWidth"),
      top + propertyOf(element, "clientHeight"),
    ],
    map: boxMap(element, style, linearOf(element)),
  };
}

/** Whether the viewport takes the overflow of the body, so the body box does not clip. */
const propagates = (
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
): boolean => {
  if (element !== doc.body) return false;
  const root = doc.defaultView!.getComputedStyle(doc.documentElement!);
  return (
    root.overflowX === "visible" &&
    root.overflowY === "visible" &&
    ![root, style].some(contained)
  );
};

/** Whether the style asks for a scroll container. */
const scrollable = (style: CSSStyleDeclaration): boolean =>
  /hidden|scroll|auto/.test(style.overflowX + style.overflowY);

/** Whether an element, and not the viewport, scrolls its overflow. */
export const scrolls = (
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
): boolean => scrollable(style) && !propagates(doc, element, style);

/** The area to which an element clips the boxes that it holds, inside the bounds. */
export function overflowBounds(
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
  linearOf: LinearOf,
  bounds: Edges,
): Area | null {
  const paint = paintContained(element, style);
  const overflow = /(hidden|clip|scroll|auto)/;
  const clipX = paint || overflow.test(style.overflowX);
  const clipY = paint || overflow.test(style.overflowY);
  if ((!clipX && !clipY) || propagates(doc, element, style)) return null;
  const port = scrollport(doc, element, style, linearOf);
  if (!port) return null;
  let { area, map } = port;
  const [, box, , margin = 0] =
    /^([a-z]+-box)?( ?([\d.]+)px)?$/.exec(style.overflowClipMargin ?? "") ?? [];
  // A clip margin applies to a box that clips on both axes and cannot scroll.
  // The viewport takes the overflow of the root, but not its paint containment.
  if (
    (paint || map !== viewportMap) &&
    (box || Number(margin)) &&
    clipX &&
    clipY &&
    !scrollable(style)
  ) {
    if (map === viewportMap) map = boxMap(element, style, linearOf(element));
    area = boxEdges(style, map.__size, box ?? "padding-box").map(
      (edge, axis) => edge + (axis < 2 ? -margin : +margin),
    ) as Edges;
  }
  // An axis that does not clip ends past the bounds.
  const far = distances(map, [0, 0, 0, 0], bounds);
  return clipAt(map, [
    clipX ? area[0] : far[0] - 1,
    clipY ? area[1] : far[1] - 1,
    clipX ? area[2] : far[2] + 1,
    clipY ? area[3] : far[3] + 1,
  ]);
}
