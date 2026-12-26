import { elementMethods, propertyOf } from "../dom_methods.js";
import type { Box } from "../frame_adapter.js";

import { boundedPixel, nodeClipper, viewport } from "./clipping.js";
import { combineEdges, edges, type Edges } from "./edges.js";
import { cutPieces, inside, outermost, visible } from "./pieces.js";
import { rectsOf } from "./reference_boxes.js";

export const hasText = (text: Text): boolean => /[^\t\n\f\r ]/.test(text.data);
export const nodeRects = (doc: Document, node: Node): DOMRectList => {
  if (node.nodeType !== 3) return rectsOf(node as Element);
  const range = doc.createRange();
  range.selectNodeContents(node);
  return range.getClientRects();
};
const GRID = 16;
/** Read actual element/text rectangles, clipping each node's own ancestors. */
const clippedGeometry = (doc: Document) => {
  const { contains, getClientRects } = elementMethods(doc);
  const frame = viewport(doc);
  frame.forEach((value) => boundedPixel(value));
  const { clip: clipOf, paints } = nodeClipper(doc, frame);
  // Every box lies inside the viewport, so only a rectangle that meets the
  // viewport can cut one. A grid over the viewport finds the rectangles that
  // meet a box, in document order.
  const occluders: (readonly [Element, Edges])[] = [];
  const cells: number[][] = [];
  const span = (box: Edges, visit: (cell: number[]) => void) => {
    const [left, top, right, bottom] = box.map((value, axis) =>
      Math.min(GRID - 1, Math.floor((value * GRID) / frame[(axis % 2) + 2]!)),
    ) as Edges;
    for (let x = left; x <= right; x++)
      for (let y = top; y <= bottom; y++) visit((cells[x * GRID + y] ||= []));
  };
  // One list reads the rectangles of each element once.
  const read = new Map<Node, Edges[]>();
  for (const node of doc.querySelectorAll("body *")) {
    const rects = [...getClientRects.call(node)].map(edges);
    read.set(node, rects);
    for (const box of rects) {
      const shown = combineEdges(box, frame);
      if (!visible(shown)) continue;
      const index = occluders.push([node, box]) - 1;
      span(shown, (cell) => cell.push(index));
    }
  }
  // A node's boxes and the hit test of each cut do not depend on the range,
  // so nested ranges reuse them.
  const measured = new Map<Node, Edges[]>();
  const boxesOf = (node: Node) => {
    let boxes = measured.get(node);
    if (!boxes) {
      const rects = read.get(node) ?? [...nodeRects(doc, node)].map(edges);
      // A rectangle outside the viewport stays outside after clipping.
      const clip = rects.some((rect) => visible(combineEdges(rect, frame)))
        ? clipOf(node)
        : frame;
      boxes = rects.map((rect) => combineEdges(rect, clip)).filter(visible);
      measured.set(node, boxes);
    }
    return boxes;
  };
  const hits = new Map<Edges, Map<number, boolean>>();
  const stacks = new Map<string, readonly Element[]>();
  const covers = (
    node: Node,
    box: Edges,
    index: number,
    cut: Edges,
    pieces: readonly Edges[],
  ) => {
    const known = hits.get(box) ?? new Map<number, boolean>();
    hits.set(box, known);
    let hit = known.get(index);
    if (hit !== undefined) return hit;

    const x = (cut[0] + cut[2]) / 2;
    const y = (cut[1] + cut[3]) / 2;
    const point = `${x},${y}`;
    let stack = stacks.get(point);
    if (!stack) {
      // A new hit stack costs the most here, so only a cut that can remove a
      // part reads one. The parts depend on the range, so no answer is kept.
      if (!pieces.some((piece) => visible(combineEdges(piece, cut))))
        return false;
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
    node: Node,
    outside: (candidate: Element) => boolean,
    result: Edges[],
    merge?: boolean,
  ) => {
    for (const box of boxesOf(node)) {
      if (merge && result.slice(0, 64).some((part) => inside(box, part)))
        continue;
      const near = new Set<number>();
      span(box, (cell) => cell.forEach((index) => near.add(index)));
      let pieces = [box];
      for (const index of [...near].sort((a, b) => a - b)) {
        const [candidate, rect] = occluders[index]!;
        const overlap = combineEdges(box, rect);
        if (!visible(overlap) || !outside(candidate)) continue;
        const cut = combineEdges(overlap, clipOf(candidate));
        if (visible(cut) && covers(node, box, index, cut, pieces))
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
export function* rangeNodes(doc: Document, range: Range): Generator<Node> {
  const root = range.commonAncestorContainer;
  const start = range.startContainer;
  const walker = doc.createTreeWalker(root, 5);
  const first =
    (range.startOffset && propertyOf(start, "childNodes")[range.startOffset]) ||
    start;
  walker.currentNode = first;
  const type = propertyOf(first, "nodeType");
  for (
    let node =
      first !== root && (type === 1 || type === 3) ? first : walker.nextNode();
    node;
    node = walker.nextNode()
  ) {
    const order = range.comparePoint(node, 0);
    if (order > 0) return;
    if (!order) yield node;
  }
}

export const geometry = (doc: Document) => {
  const measure = clippedGeometry(doc);
  return (range: Range): Box[] => {
    const membership = new Map<Element, boolean>();
    const result: Edges[] = [];
    const outside = (candidate: Element) => {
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

export const elementGeometry = (doc: Document) => {
  const { contains } = elementMethods(doc);
  const measure = clippedGeometry(doc);
  return (element: Element): Box[] => {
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
