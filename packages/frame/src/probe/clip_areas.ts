/** The part of the viewport that the clips of an element leave. */

import { combineEdges, type Edges } from "./edges.js";
import { visible } from "./pieces.js";

export type Point = readonly [x: number, y: number];

/** A convex shape, as its corners in the order of the corners of a rectangle. */
export type Shape = readonly Point[];

/** A part of the viewport: the part of the bounds inside the shape. */
export interface Area {
  readonly __bounds: Edges;
  /** Only an area that is cut at an oblique angle has a shape. */
  readonly __shape?: Shape | undefined;
}

export const cornersOf = ([left, top, right, bottom]: Edges): Shape => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
];

/** The part of a convex shape inside another one. An empty shape has no corners. */
const overlap = (shape: Shape, other: Shape): Shape =>
  other.reduce(
    (points, [x, y], index) => {
      const [nextX, nextY] = other[(index + 1) % other.length]!;
      const inner = (point: Point) =>
        (nextX - x) * (point[1] - y) - (nextY - y) * (point[0] - x);
      return points.flatMap((point, index) => {
        const last = points.at(index - 1)!;
        const from = inner(last);
        const to = inner(point);
        const part = from / (from - to);
        const crossing: Shape =
          from * to < 0
            ? [
                [
                  last[0] + (point[0] - last[0]) * part,
                  last[1] + (point[1] - last[1]) * part,
                ],
              ]
            : [];
        return to < 0 ? crossing : [...crossing, point];
      });
    },
    other.length ? shape : [],
  );

export const combineAreas = (a: Area, b: Area): Area => ({
  __bounds: combineEdges(a.__bounds, b.__bounds),
  __shape:
    a.__shape && b.__shape
      ? overlap(a.__shape, b.__shape)
      : (a.__shape ?? b.__shape),
});

/** The same area with the smallest bounds. */
export function tightArea(area: Area): Area {
  const { __bounds: bounds, __shape: shape } = area;
  if (!shape) return area;
  const points = visible(bounds) ? overlap(shape, cornersOf(bounds)) : [];
  const twiceSize = points.reduce((sum, [x, y], index) => {
    const [lastX, lastY] = points.at(index - 1)!;
    return sum + lastX * y - x * lastY;
  }, 0);
  // Shapes that only touch share a line, which shows nothing.
  if (Math.abs(twiceSize) < 0.1)
    return { __bounds: [bounds[0], bounds[1], bounds[0], bounds[1]] };
  // An edge at the bounds keeps their value, and any other edge goes to a grid.
  // So equal edges of two areas stay equal, and no cut leaves a sliver.
  const edge = (index: number, outermost: typeof Math.min): number => {
    const value = outermost(...points.map((point) => point[index % 2]!));
    return Math.abs(value - bounds[index]!) < 0.002
      ? bounds[index]!
      : Math.round(value * 1024) / 1024;
  };
  return {
    __bounds: [
      edge(0, Math.min),
      edge(1, Math.min),
      edge(2, Math.max),
      edge(3, Math.max),
    ],
    __shape: points,
  };
}
