import {
  elementMethods,
  isText,
  pageDocument,
  propertyOf,
  tagOf,
} from "../dom_methods.js";
import type { Box } from "../frame_adapter.js";
import type { PageDocument, PageElement, PageNode } from "../page_types.js";

import { clipShape } from "./clip_shapes.js";
import {
  contained,
  escapeOf,
  holds,
  inlineBox,
  inTopLayer,
  paintContained,
  skipsContent,
  type Escape,
} from "./containing_blocks.js";
import { combineEdges, edges, type Edges } from "./edges.js";
import { boundsOf, boxEdges, boxScale } from "./reference_boxes.js";

export const viewport = (doc: PageDocument): Edges => {
  const root = doc.scrollingElement;
  return root
    ? [0, 0, propertyOf(root, "clientWidth"), propertyOf(root, "clientHeight")]
    : [0, 0, doc.defaultView!.innerWidth, doc.defaultView!.innerHeight];
};

/** The visible client area and the factor from scroll pixels to viewport pixels. */
export function scrollport(
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
): { bounds: Edges; scaleX: number; scaleY: number } | undefined {
  if (element === doc.scrollingElement)
    return { bounds: viewport(doc), scaleX: 1, scaleY: 1 };

  if (
    style.display === "contents" ||
    style.display === "none" ||
    inlineBox(element, style)
  )
    return undefined;

  const rect = boundsOf(element);
  const clientWidth = propertyOf(element, "clientWidth");
  const clientHeight = propertyOf(element, "clientHeight");
  if (!("offsetWidth" in element) && !clientWidth && !clientHeight)
    return { bounds: edges(rect), scaleX: 1, scaleY: 1 };

  const [scaleX, scaleY] = boxScale(element, rect);
  const left = rect.left + propertyOf(element, "clientLeft") * scaleX;
  const top = rect.top + propertyOf(element, "clientTop") * scaleY;
  return {
    bounds: [
      left,
      top,
      left + clientWidth * scaleX,
      top + clientHeight * scaleY,
    ],
    scaleX,
    scaleY,
  };
}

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

/** The edges at which an element clips the boxes that it holds. */
function overflowBounds(
  doc: PageDocument,
  element: PageElement,
  style: CSSStyleDeclaration,
  bounds: Edges,
): Edges | null {
  const paint = paintContained(element, style);
  const overflow = /(hidden|clip|scroll|auto)/;
  const clipX = paint || overflow.test(style.overflowX);
  const clipY = paint || overflow.test(style.overflowY);
  if ((!clipX && !clipY) || propagates(doc, element, style)) return null;
  const port = scrollport(doc, element, style);
  if (!port) return null;
  let clip = port.bounds;
  const [, box, , margin = 0] =
    /^([a-z]+-box)?( ?([\d.]+)px)?$/.exec(style.overflowClipMargin ?? "") ?? [];
  // A clip margin applies to a box that clips on both axes and cannot scroll.
  if (
    (box || Number(margin)) &&
    clipX &&
    clipY &&
    !/(hidden|scroll|auto)/.test(style.overflowX + style.overflowY)
  )
    clip = boxEdges(element, style, box ?? "padding-box").map(
      (edge, axis) =>
        edge +
        (axis < 2 ? -margin : +margin) * (axis % 2 ? port.scaleY : port.scaleX),
    ) as Edges;
  return [
    clipX ? clip[0] : bounds[0],
    clipY ? clip[1] : bounds[1],
    clipX ? clip[2] : bounds[2],
    clipY ? clip[3] : bounds[3],
  ];
}

type ClipEntry = {
  readonly style: CSSStyleDeclaration;
  /** The clip of the boxes below that escape in each way. */
  readonly below: Partial<Record<Escape, Edges>>;
  overflow?: Edges | null;
  shape?: Edges | null;
  own?: Edges;
  opaque?: boolean;
  paints?: boolean;
};

/** Read ancestor clips and paint once for all boxes in one measurement. */
export function nodeClipper(doc: PageDocument, bounds: Edges) {
  const win = doc.defaultView!;
  const entries = new Map<PageElement, ClipEntry>();
  const hidden: Edges = [bounds[0], bounds[1], bounds[0], bounds[1]];
  const entryFor = (element: PageElement): ClipEntry => {
    let entry = entries.get(element);
    if (!entry) {
      entry = { style: win.getComputedStyle(element), below: {} };
      entries.set(element, entry);
    }
    return entry;
  };
  const shapeOf = (element: PageElement, entry: ClipEntry) => {
    if (entry.shape === undefined)
      entry.shape = clipShape(element, entry.style);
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

  const ancestorClip = (start: PageElement | null, escape: Escape): Edges => {
    const pending: [Edges[], ClipEntry, Escape][] = [];
    let clip = bounds;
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
          entry.overflow = overflowBounds(doc, element, entry.style, bounds);
        if (entry.overflow) clips.push(entry.overflow);
        escape = escapeOf(entry.style);
      }
      if (inTopLayer(element, entry.style)) break;
    }
    for (const [clips, entry, escape] of pending.reverse())
      clip = entry.below[escape] = clips.reduce(
        (a, b) => combineEdges(a, b),
        clip,
      );
    return clip;
  };
  const clip = (node: PageNode): Edges => {
    const known = entries.get(node as PageElement)?.own;
    if (known) return known;
    if (isText(node))
      return paints(node) ? ancestorClip(node.parentElement, 0) : hidden;
    const element = node as PageElement;
    const entry = entryFor(element);
    if (!paints(element)) return (entry.own = hidden);
    const outer = inTopLayer(element, entry.style)
      ? bounds
      : ancestorClip(
          propertyOf(element, "parentElement"),
          escapeOf(entry.style),
        );
    const shape = shapeOf(element, entry);
    return (entry.own = shape ? combineEdges(outer, shape) : outer);
  };
  return { clip, paints };
}

/** Clip one node in the host page to its supplied bounds and ancestors. */
export function clipNode(node: Node, bounds: Edges): Edges {
  return nodeClipper(pageDocument(node.ownerDocument!), bounds).clip(node);
}
