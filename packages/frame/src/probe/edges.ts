/** Viewport rectangles use edge tuples to share clipping across both measurers. */
export type Edges = [left: number, top: number, right: number, bottom: number];

export const edges = (rect: DOMRect): Edges => [
  rect.left,
  rect.top,
  rect.right,
  rect.bottom,
];

export const combineEdges = (a: Edges, b: Edges, union = false): Edges =>
  a.map((value, axis) =>
    (axis < 2 === union ? Math.min : Math.max)(value, b[axis]!),
  ) as Edges;
