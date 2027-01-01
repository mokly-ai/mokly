import {
  elementMethods,
  isElement,
  propertyOf,
  windowOf,
} from "../dom_methods.js";
import type { InstanceBoxModel } from "../frame_adapter.js";
import type { PageDocument, PageElement, PageNode } from "../page_types.js";

import {
  clipAt,
  distances,
  linearChain,
  type BoxMap,
  type Linear,
} from "./box_maps.js";
import { boundedBox, boundedPixel } from "./clipping.js";
import {
  escapeOf,
  holds,
  inTopLayer,
  type Escape,
} from "./containing_blocks.js";
import { combineEdges, edges, type Edges } from "./edges.js";
import { boundsOf, boxEdges, rectsOf } from "./reference_boxes.js";
import { scrollport, scrolls } from "./scrollports.js";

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

/**
 * The least scroll that shows a box whose edges lie this far past the edges of
 * the view: the middle one of both distances and 0. A larger box thus stops at
 * its nearer edge, and a box that fills the view stays.
 */
const nearest = (past: Edges, axis: 0 | 1): number =>
  [past[axis], past[axis + 2]!, 0].sort((a, b) => a - b)[1]!;

/**
 * The map of a container from its laid out size. The map itself uses a size
 * in whole pixels, so a container of 300.4 pixels seems to have a scale.
 */
function laidOut(
  style: CSSStyleDeclaration,
  { __linear: [a, b, c, d], __size: [width, height] }: BoxMap,
): Linear {
  // The computed sizes are the sizes of the box that `box-sizing` names.
  const [left, top, right, bottom] = boxEdges(style, [0, 0], style.boxSizing);
  const ratio = (whole: number, size: number) => {
    // A computed size has its own small error. A rounding under a `zoom` can
    // pass one pixel. More is another cause, such as a scrollbar.
    const rest = Math.abs(size - whole);
    return whole && rest > 0.02 && rest < 2 ? whole / size : 1;
  };
  const x = ratio(width, parseFloat(style.width) + left - right);
  const y = ratio(height, parseFloat(style.height) + top - bottom);
  return [a * x, b * x, c * y, d * y];
}

/** Farther than a browser lays out a box, in the own pixels of a container. */
const FAR = 1e8;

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
  const linearOf = linearChain(styleOf);
  let parent: PageElement | null = propertyOf(node, "parentElement");
  let escape: Escape = 0;
  if (isElement(node)) {
    const style = styleOf(node);
    escape = escapeOf(style);
    parent = outer(node, style);
  }
  // How far the inner containers hide each side of a box that is larger than them.
  let hidden: Edges = [0, 0, 0, 0];
  const shown = () => {
    const box = first();
    return box && (edges(box).map((edge, i) => edge + hidden[i]!) as Edges);
  };
  while (parent) {
    const element: PageElement = parent;
    const style = styleOf(element);
    parent = element === doc.documentElement ? null : outer(element, style);
    if (!holds(doc, element, style, escape)) continue;
    escape = escapeOf(style);
    const box = shown();
    if (!box) return;
    const port = scrollport(doc, element, style, linearOf);
    if (!port) continue;
    const { area, map } = port;
    const past = distances(map, area, box, laidOut(style, map));
    elementMethods(win).scrollBy.call(
      element,
      nearest(past, 0),
      nearest(past, 1),
    );
    // A turn leaves a small error in the edges of a box that just fits.
    const larger = (axis: number) => past[axis + 2]! - past[axis]! > 0.01;
    const rest = scrolls(doc, element, style) && shown();
    if (!rest) continue;
    const view = area.map((edge, i) =>
      larger(i % 2) ? edge : i < 2 ? -FAR : FAR,
    ) as Edges;
    const part = combineEdges(rest, clipAt(map, view).__bounds);
    // A box without a width or a height still has a place.
    if (part[0] <= part[2] && part[1] <= part[3])
      hidden = hidden.map((edge, i) => edge + part[i]! - rest[i]!) as Edges;
  }
}
