import {
  elementMethods,
  isText,
  pageDocument,
  propertyOf,
  tagOf,
} from "../dom_methods.js";
import type { Box } from "../frame_adapter.js";
import type { PageDocument, PageElement, PageNode } from "../page_types.js";

import { linearChain, turnedShape } from "./box_maps.js";
import { combineAreas, tightArea, type Area } from "./clip_areas.js";
import { clipShape } from "./clip_shapes.js";
import {
  escapeOf,
  holds,
  inTopLayer,
  skipsContent,
  type Escape,
} from "./containing_blocks.js";
import type { Edges } from "./edges.js";
import { inside, visible } from "./pieces.js";
import { rectsOf } from "./reference_boxes.js";
import { overflowBounds } from "./scrollports.js";

export const boundedPixel = (value: number, minimum = 0): number => {
  if (!(value >= minimum && value <= 1000000)) throw "limit";
  return value;
};

export const boundedBox = (
  x: number,
  y: number,
  width: number,
  height: number,
): Box => ({
  x: boundedPixel(x, -1000000),
  y: boundedPixel(y, -1000000),
  width: boundedPixel(width),
  height: boundedPixel(height),
});

type ClipEntry = {
  readonly style: CSSStyleDeclaration;
  /** The clip of the boxes below that escape in each way. */
  readonly below: Partial<Record<Escape, Area>>;
  overflow?: Area | null;
  shape?: Area | null;
  own?: Area;
  opaque?: boolean;
  paints?: boolean;
};

/** Read ancestor clips and paint once for all boxes in one measurement. */
export function nodeClipper(doc: PageDocument, bounds: Edges) {
  const win = doc.defaultView!;
  const entries = new Map<PageElement, ClipEntry>();
  const all: Area = { __bounds: bounds };
  const hidden: Area = {
    __bounds: [bounds[0], bounds[1], bounds[0], bounds[1]],
  };
  const entryFor = (element: PageElement): ClipEntry => {
    let entry = entries.get(element);
    if (!entry) {
      entry = { style: win.getComputedStyle(element), below: {} };
      entries.set(element, entry);
    }
    return entry;
  };
  const linearOf = linearChain((element) => entryFor(element).style);
  const shapeOf = (element: PageElement, entry: ClipEntry) => {
    if (entry.shape === undefined)
      entry.shape = clipShape(element, entry.style, linearOf);
    return entry.shape;
  };

  /** Whether no box from the element up to the root has an opacity of 0. */
  const opaque = (element: PageElement): boolean => {
    const pending: ClipEntry[] = [];
    let result = true;
    for (
      let current: PageElement | null = element;
      current && result;
      current = propertyOf(current, "parentElement")
    ) {
      const entry = entryFor(current);
      if (entry.opaque !== undefined) {
        result = entry.opaque;
        break;
      }
      pending.push(entry);
      result =
        entry.style.opacity !== "0" || entry.style.display === "contents";
    }
    for (const entry of pending) entry.opaque = result;
    return result;
  };
  /** Whether the browser lays out the node but skips its paint. */
  const skipped = (node: PageNode): boolean => {
    let child: PageNode = node;
    let box = isText(node) ? node.parentElement : (node as PageElement);
    while (box && entryFor(box).style.display === "contents") {
      child = box;
      box = propertyOf(box, "parentElement");
    }
    if (!box) return false;
    if (elementMethods(win).checkVisibility?.call(box) === false) return true;
    // The method reports the box itself, not the content that it skips.
    return (
      box !== node &&
      (skipsContent(box, entryFor(box).style) ||
        (tagOf(box) === "details" &&
          propertyOf(child, "nodeName") !== "SUMMARY" &&
          win.getComputedStyle(box, "::details-content").contentVisibility ===
            "hidden"))
    );
  };
  const paints = (node: PageNode): boolean => {
    const known = entries.get(node as PageElement)?.paints;
    if (known !== undefined) return known;
    const element = isText(node) ? node.parentElement : (node as PageElement);
    if (!element) return true;
    const entry = entryFor(element);
    const read = () =>
      entry.style.visibility === "visible" && opaque(element) && !skipped(node);
    return element === node ? (entry.paints = read()) : read();
  };

  const ancestorClip = (start: PageElement | null, escape: Escape): Area => {
    const pending: [Area[], ClipEntry, Escape][] = [];
    let clip = all;
    for (
      let element = start;
      element;
      element = propertyOf(element, "parentElement")
    ) {
      const entry = entryFor(element);
      const known = entry.below[escape];
      if (known) {
        clip = known;
        break;
      }
      const shape = shapeOf(element, entry);
      const clips = shape ? [shape] : [];
      pending.push([clips, entry, escape]);
      if (holds(doc, element, entry.style, escape)) {
        if (entry.overflow === undefined)
          entry.overflow = overflowBounds(
            doc,
            element,
            entry.style,
            linearOf,
            bounds,
          );
        if (entry.overflow) clips.push(entry.overflow);
        escape = escapeOf(entry.style);
      }
      if (inTopLayer(element, entry.style)) break;
    }
    for (const [clips, entry, escape] of pending.reverse())
      clip = entry.below[escape] = clips.reduce(combineAreas, clip);
    return clip;
  };
  const clipOf = (node: PageNode): Area => {
    const known = entries.get(node as PageElement)?.own;
    if (known) return known;
    if (isText(node))
      return paints(node) ? ancestorClip(node.parentElement, 0) : hidden;
    const element = node as PageElement;
    const entry = entryFor(element);
    if (!paints(element)) return (entry.own = hidden);
    const outer = inTopLayer(element, entry.style)
      ? all
      : ancestorClip(
          propertyOf(element, "parentElement"),
          escapeOf(entry.style),
        );
    const shape = shapeOf(element, entry);
    return (entry.own = shape ? combineAreas(outer, shape) : outer);
  };
  /** The visible part of a rectangle of a node. */
  const clip = (node: PageNode, rect: Edges): Area => {
    const area = clipOf(node);
    const own: Area = { __bounds: rect };
    const shown = combineAreas(area, own);
    // Only a cut can leave less of a turned box than its bounds.
    if (!area.__shape && inside(rect, shown.__bounds)) return shown;
    const element = isText(node) ? node.parentElement : (node as PageElement);
    const __shape =
      element &&
      visible(shown.__bounds) &&
      turnedShape(
        element,
        entryFor(element).style,
        linearOf(element),
        rect,
        element === node && rectsOf(element).length === 1,
      );
    return tightArea(
      __shape ? combineAreas(area, { __bounds: rect, __shape }) : shown,
    );
  };
  return { clip, paints };
}

/** Clip one node in the host page to its supplied bounds and ancestors. */
export const clipNode = (node: Node, bounds: Edges): Edges =>
  nodeClipper(pageDocument(node.ownerDocument!), bounds).clip(node, bounds)
    .__bounds;
