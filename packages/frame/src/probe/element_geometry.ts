import {
  elementMethods,
  isElement,
  propertyOf,
  windowOf,
} from "../dom_methods.js";
import type { InstanceBoxModel } from "../frame_adapter.js";
import type { PageDocument, PageElement, PageNode } from "../page_types.js";

import { boundedBox, boundedPixel, scrollport } from "./clipping.js";
import {
  escapeOf,
  holds,
  inTopLayer,
  type Escape,
} from "./containing_blocks.js";
import { edges, type Edges } from "./edges.js";
import { boundsOf, rectsOf } from "./reference_boxes.js";

export function measureBoxModel(element: PageElement): InstanceBoxModel | null {
  if (!rectsOf(element).length) return null;
  const rect = boundsOf(element);
  const style = windowOf(element).getComputedStyle(element);
  const sides = (border: boolean) => {
    const widths = (["Top", "Right", "Bottom", "Left"] as const).map((side) => {
      const property = border
        ? (`border${side}Width` as const)
        : (`padding${side}` as const);
      return boundedPixel(parseFloat(style[property]));
    });
    return {
      top: widths[0]!,
      right: widths[1]!,
      bottom: widths[2]!,
      left: widths[3]!,
    };
  };
  return {
    box: boundedBox(rect.left, rect.top, rect.width, rect.height),
    border: sides(true),
    padding: sides(false),
  };
}

function nearest(rect: Edges, bounds: Edges, axis: 0 | 1): number {
  const start = rect[axis] - bounds[axis];
  const end = rect[axis + 2]! - bounds[axis + 2]!;
  return start < 0 && end > 0 ? 0 : Math.min(0, start) || Math.max(0, end);
}

/**
 * Scroll each container that holds the node, and measure again after each
 * scroll.
 */
export function scrollFirstBox(
  doc: PageDocument,
  first: () => DOMRect | undefined,
  node: PageNode,
): void {
  const win = doc.defaultView!;
  const styleOf = (element: PageElement) => win.getComputedStyle(element);
  const outer = (element: PageElement, style: CSSStyleDeclaration) =>
    inTopLayer(element, style)
      ? doc.documentElement
      : propertyOf(element, "parentElement");
  let parent: PageElement | null = propertyOf(node, "parentElement");
  let escape: Escape = 0;
  if (isElement(node)) {
    const style = styleOf(node);
    escape = escapeOf(style);
    parent = outer(node, style);
  }
  while (parent) {
    const element: PageElement = parent;
    const style = styleOf(element);
    parent = element === doc.documentElement ? null : outer(element, style);
    if (!holds(doc, element, style, escape)) continue;
    escape = escapeOf(style);
    const box = first();
    if (!box) return;
    const port = scrollport(doc, element, style);
    if (!port) continue;
    const rect = edges(box);
    const { bounds, scaleX, scaleY } = port;
    elementMethods(win).scrollBy.call(
      element,
      scaleX ? nearest(rect, bounds, 0) / scaleX : 0,
      scaleY ? nearest(rect, bounds, 1) / scaleY : 0,
    );
  }
}
