import {
  elementMethods,
  isElement,
  isText,
  propertyOf,
} from "../dom_methods.js";
import type { Box } from "../frame_adapter.js";
import type {
  PageDocument,
  PageElement,
  PageNode,
  PageRange,
  PageText,
} from "../page_types.js";

import { combineAreas, tightArea, type Area } from "./clip_areas.js";
import { boundedPixel, nodeClipper } from "./clipping.js";
import { combineEdges, edges, type Edges } from "./edges.js";
import { cutPieces, inside, outermost, visible } from "./pieces.js";
import { rectsOf } from "./reference_boxes.js";
import { viewport } from "./scrollports.js";

export const hasText = (text: PageText): boolean =>
  /[^\t\n\f\r ]/.test(text.data);
export const nodeRects = (doc: PageDocument, node: PageNode): DOMRectList => {
  if (!isText(node)) return rectsOf(node as PageElement);
  const range = doc.createRange();
  range.selectNodeContents(node);
  return range.getClientRects();
};
const meets = (pieces: readonly Edges[], cut: Edges): boolean =>
  pieces.some((piece) => visible(combineEdges(piece, cut)));
const GRID = 16;
/** Read actual element/text rectangles, clipping each node's own ancestors. */
const clippedGeometry = (doc: PageDocument) => {
  const { contains, getClientRects } = elementMethods(doc.defaultView!);
  const frame = viewport(doc);
  frame.forEach((value) => boundedPixel(value));
  const { clip, paints } = nodeClipper(doc, frame);
  // Every box lies inside the viewport, so only a rectangle that meets the
  // viewport can cut one. A grid over the viewport finds the rectangles that
  // meet a box, in document order.
  const occluders: (readonly [PageElement, Edges])[] = [];
  const shown: Area[] = [];
  const cells: number[][] = [];
  const span = (box: Edges, visit: (cell: number[]) => void) => {
    const [left, top, right, bottom] = box.map((value, axis) =>
      Math.min(GRID - 1, Math.floor((value * GRID) / frame[(axis % 2) + 2]!)),
    ) as Edges;
    for (let x = left; x <= right; x++)
      for (let y = top; y <= bottom; y++) visit((cells[x * GRID + y] ||= []));
  };
  // One list reads the rectangles of each element once.
  const read = new Map<PageNode, Edges[]>();
  for (const node of doc.querySelectorAll("body *")) {
    const rects = [...getClientRects.call(node)].map(edges);
    read.set(node, rects);
    for (const box of rects) {
      const part = combineEdges(box, frame);
      if (!visible(part)) continue;
      const index = occluders.push([node, box]) - 1;
      span(part, (cell) => cell.push(index));
    }
  }
  // A node's boxes and the hit test of each cut do not depend on the range,
  // so nested ranges reuse them.
  const measured = new Map<PageNode, Area[]>();
  const boxesOf = (node: PageNode) => {
    let boxes = measured.get(node);
    if (!boxes) {
      const rects = read.get(node) ?? [...nodeRects(doc, node)].map(edges);
      // A rectangle outside the viewport stays outside after clipping.
      boxes = rects
        .filter((rect) => visible(combineEdges(rect, frame)))
        .map((rect) => clip(node, rect))
        .filter((area) => visible(area.__bounds));
      measured.set(node, boxes);
    }
    return boxes;
  };
  const hits = new Map<Area, Map<number, boolean>>();
  const stacks = new Map<string, readonly PageElement[]>();
  const covers = (
    node: PageNode,
    area: Area,
    index: number,
    cut: Edges,
    pieces: readonly Edges[],
  ) => {
    const known = hits.get(area) ?? new Map<number, boolean>();
    hits.set(area, known);
    let hit = known.get(index);
    if (hit !== undefined) return hit;

    const x = (cut[0] + cut[2]) / 2;
    const y = (cut[1] + cut[3]) / 2;
    const point = `${x},${y}`;
    let stack = stacks.get(point);
    if (!stack) {
      // A new hit stack costs the most here, so only a cut that can remove a
      // part reads one. The parts depend on the range, so no answer is kept.
      if (!meets(pieces, cut)) return false;
      stacks.set(point, (stack = doc.elementsFromPoint(x, y)));
    }

    const cover = occluders[index]![0];
    hit = false;
    for (const element of stack) {
      if (contains.call(element, node) || contains.call(node, element)) break;
      if (contains.call(cover, element) && paints(element)) {
        hit = true;
        break;
      }
    }
    known.set(index, hit);
    return hit;
  };
  // `merge` leaves out each box that an early part of the result holds. No part
  // of such a box is outermost, so its covers need no search. The bound keeps
  // the check cheap in a range with thousands of parts.
  return (
    node: PageNode,
    outside: (candidate: PageElement) => boolean,
    result: Edges[],
    merge?: boolean,
  ) => {
    for (const area of boxesOf(node)) {
      const box = area.__bounds;
      if (merge && result.slice(0, 64).some((part) => inside(box, part)))
        continue;
      // The cells of a wide box repeat each rectangle. When they hold more
      // entries than the page has rectangles, the whole list is shorter.
      let near: Iterable<number> = occluders.keys();
      let entries = 0;
      span(box, (cell) => (entries += cell.length));
      if (entries <= occluders.length) {
        const found = new Set<number>();
        span(box, (cell) => cell.forEach((index) => found.add(index)));
        near = [...found].sort((a, b) => a - b);
      }
      let pieces = [box];
      for (const index of near) {
        const [candidate, rect] = occluders[index]!;
        if (!visible(combineEdges(box, rect)) || !outside(candidate)) continue;
        const cover = (shown[index] ??= clip(candidate, rect));
        if (!meets(pieces, cover.__bounds)) continue;
        const { __bounds: cut } = tightArea(combineAreas(area, cover));
        if (visible(cut) && covers(node, area, index, cut, pieces))
          pieces = cutPieces(pieces, cut);
      }
      result.push(...pieces);
    }
  };
};

const boxFromEdges = ([x, y, right, bottom]: Edges): Box => ({
  x,
  y,
  width: right - x,
  height: bottom - y,
});

/**
 * The elements and texts of a range. They are one run in document order. The
 * walk starts at the range start and stops at the first node after the range.
 */
export function* rangeNodes(
  doc: PageDocument,
  range: PageRange,
): Generator<PageNode> {
  const root = range.commonAncestorContainer;
  const start = range.startContainer;
  const walker = doc.createTreeWalker(root, 5);
  const first =
    (range.startOffset && propertyOf(start, "childNodes")[range.startOffset]) ||
    start;
  walker.currentNode = first;
  for (
    let node =
      first !== root && (isElement(first) || isText(first))
        ? first
        : walker.nextNode();
    node;
    node = walker.nextNode()
  ) {
    const order = range.comparePoint(node, 0);
    if (order > 0) return;
    if (!order) yield node;
  }
}

export const geometry = (doc: PageDocument) => {
  const measure = clippedGeometry(doc);
  return (range: PageRange): Box[] => {
    const membership = new Map<PageElement, boolean>();
    const result: Edges[] = [];
    const outside = (candidate: PageElement) => {
      let away = membership.get(candidate);
      if (away === undefined)
        membership.set(candidate, (away = !range.intersectsNode(candidate)));
      return away;
    };
    for (const node of rangeNodes(doc, range))
      measure(node, outside, result, true);
    return outermost(result).map(boxFromEdges);
  };
};

export const elementGeometry = (doc: PageDocument) => {
  const { contains } = elementMethods(doc.defaultView!);
  const measure = clippedGeometry(doc);
  return (element: PageElement): Box[] => {
    const result: Edges[] = [];
    measure(
      element,
      (candidate) =>
        !contains.call(element, candidate) &&
        !contains.call(candidate, element),
      result,
    );
    return result.map(boxFromEdges);
  };
};
