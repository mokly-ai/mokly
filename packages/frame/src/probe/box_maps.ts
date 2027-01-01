/** The 2D maps between the own pixels of a box and viewport pixels. */

import { elementMethods, propertyOf, windowOf } from "../dom_methods.js";
import type { PageElement, PageNode } from "../page_types.js";

import { cornersOf, type Area, type Point, type Shape } from "./clip_areas.js";
import { inlineBox, inTopLayer, isSet } from "./containing_blocks.js";
import { edges, type Edges } from "./edges.js";
import { visible } from "./pieces.js";
import { boundsOf, boxEdges, rectsOf, type Size } from "./reference_boxes.js";

/** A 2D map without its translation: `x' = ax + cy` and `y' = bx + dy`. */
export type Linear = readonly [a: number, b: number, c: number, d: number];

/** The product of the transforms from the root to an element, or null for a chain that is not flat. */
export type LinearOf = (element: PageElement) => Linear | null;

/** The place of a border box. Its own pixels start at its first corner. */
export interface BoxMap {
  readonly __linear: Linear;
  /** The viewport point of the first corner. */
  readonly __origin: Point;
  readonly __size: Size;
}

const SAME: Linear = [1, 0, 0, 1];

/** The map of the document's own scroller, whose client area is the viewport. */
export const viewportMap: BoxMap = {
  __linear: SAME,
  __origin: [0, 0],
  __size: [0, 0],
};

/** The bounding rectangle of a rectangle after a map. */
const mapped = (
  [a, b, c, d]: Linear,
  [left, top, right, bottom]: Edges,
): Edges => [
  Math.min(a * left, a * right) + Math.min(c * top, c * bottom),
  Math.min(b * left, b * right) + Math.min(d * top, d * bottom),
  Math.max(a * left, a * right) + Math.max(c * top, c * bottom),
  Math.max(b * left, b * right) + Math.max(d * top, d * bottom),
];

/** The map back. A map onto a line goes back only on the axis that it keeps. */
const inverse = ([a, b, c, d]: Linear): Linear => {
  const area = a * d - b * c;
  return area
    ? [d / area, -b / area, -c / area, a / area]
    : [a && 1 / a, 0, 0, d && 1 / d];
};

const shifted = (box: Edges, [x, y]: Point): Edges =>
  box.map((edge, axis) => edge + (axis % 2 ? y : x)) as Edges;

const moved = ([a, b, c, d]: Linear, [x, y]: Point, [dx, dy]: Point): Point => [
  x + a * dx + c * dy,
  y + b * dx + d * dy,
];

/** Whether a turned rectangle fills less than its bounding rectangle. */
const oblique = ([a, b, c, d]: Linear): boolean =>
  Math.abs(a * c) + Math.abs(b * d) >
  1e-9 * (Math.abs(a * d) + Math.abs(b * c));

/** The corners of an area in the own pixels of a box. */
const placed = (
  { __linear: linear, __origin: origin }: Omit<BoxMap, "__size">,
  area: Edges,
): Shape => {
  const corners = cornersOf(area).map((point) => moved(linear, origin, point));
  // A mirror turns the order around.
  return linear[0] * linear[3] < linear[1] * linear[2]
    ? corners.reverse()
    : corners;
};

/** The clip at an area in the own pixels of a box. An empty area stays empty. */
export function clipAt(map: BoxMap, area: Edges): Area {
  const [left, top, right, bottom] = area;
  const some = visible(area);
  return {
    __bounds: shifted(
      mapped(
        map.__linear,
        some ? [0, 0, right - left, bottom - top] : [0, 0, 0, 0],
      ),
      moved(map.__linear, map.__origin, [left, top]),
    ),
    __shape: some && oblique(map.__linear) ? placed(map, area) : undefined,
  };
}

/**
 * How far a viewport rectangle lies past each edge of an area, in the own
 * pixels of a box, which `back` turns and scales to viewport pixels.
 */
export function distances(
  { __linear: linear, __origin: origin }: BoxMap,
  [left, top, right, bottom]: Edges,
  box: Edges,
  back = linear,
): Edges {
  const start = moved(linear, origin, [left, top]);
  const end = moved(linear, start, [right - left, bottom - top]);
  const from = ([x, y]: Point) => mapped(inverse(back), shifted(box, [-x, -y]));
  const [x, y] = from(start);
  const [, , endX, endY] = from(end);
  return [x, y, endX, endY];
}

/** Read the transforms of each element once for one measurement. */
export function linearChain(
  styleOf: (element: PageElement) => CSSStyleDeclaration,
): LinearOf {
  const known = new Map<PageElement, Linear | null>();
  const own = (element: PageElement, outer: Linear): Linear | null => {
    const style = styleOf(element);
    // An inline image takes its transforms, and only such a box has these sizes.
    const sized =
      propertyOf(element, "clientWidth") || propertyOf(element, "clientLeft");
    if (style.display === "contents" || (inlineBox(element, style) && !sized))
      return outer;
    const { rotate, scale, transform } = style;
    const attribute = (node: PageElement, name: string) =>
      elementMethods(windowOf(node)).getAttribute.call(node, name);
    const parent: PageElement | null = propertyOf(element, "parentElement");
    let stretch = "";
    if (parent && /none/.test(attribute(parent, "preserveAspectRatio") ?? "")) {
      const drawing = parent as PageNode<SVGSVGElement>;
      const box = propertyOf(drawing, "viewBox")?.animVal;
      if (box?.width && box.height) {
        // A drawing inside another one has no client size.
        const x =
          propertyOf(drawing, "clientWidth") ||
          propertyOf(drawing, "width").animVal.value;
        const y =
          propertyOf(drawing, "clientHeight") ||
          propertyOf(drawing, "height").animVal.value;
        stretch = `scale(${x / box.width},${y / box.height})`;
      }
    }
    if (
      isSet(style.perspective) ||
      isSet(style.offsetPath) ||
      // Some browsers do not compute a transform that an SVG attribute sets.
      (!isSet(transform) &&
        !("offsetWidth" in element) &&
        attribute(element, "transform"))
    )
      return null;
    const steps = [
      stretch,
      isSet(rotate) && `rotate(${rotate})`,
      isSet(scale) && `scale(${scale.replace(" ", ",")})`,
      isSet(transform) && transform,
    ].filter(Boolean);
    if (!steps.length) return outer;
    try {
      // The matrix refuses a rotation or a scale in space.
      const { a, b, c, d, is2D } = new (windowOf(element).DOMMatrix)(
        `matrix(${outer.join()},0,0) ${steps.join(" ")}`,
      );
      return is2D ? [a, b, c, d] : null;
    } catch {
      return null;
    }
  };
  return (element) => {
    const pending: PageElement[] = [];
    let linear: Linear | null = SAME;
    for (let current: PageElement | null = element; current;) {
      const found = known.get(current);
      if (found !== undefined) {
        linear = found;
        break;
      }
      pending.push(current);
      current = inTopLayer(current, styleOf(current))
        ? null
        : propertyOf(current, "parentElement");
    }
    for (const current of pending.reverse())
      known.set(current, (linear = linear && own(current, linear)));
    return linear;
  };
}

/** Whether the page gives the size of a box before the transforms. */
export const hasOwnSize = (element: PageElement): boolean =>
  "offsetWidth" in element ||
  propertyOf(element, "clientWidth") > 0 ||
  propertyOf(element, "clientHeight") > 0;

/**
 * The map of an element. Its transforms give the turn. The bounds of its box
 * give the scale on each axis, so `zoom` and a `viewBox` count too. Without a
 * flat chain, the map only scales each axis of a box that has an own size.
 */
export function boxMap(
  element: PageElement,
  style: CSSStyleDeclaration,
  linear: Linear | null,
): BoxMap {
  const bounds = boundsOf(element);
  const lines = inlineBox(element, style) ? rectsOf(element) : [];
  // The bounds of turned lines say nothing about the size of one line.
  if (lines.length > 1 && linear && oblique(linear)) linear = null;
  const html = element as PageNode<HTMLElement>;
  const [left, top, right, bottom] = boxEdges(style, [0, 0], "padding-box");
  const own =
    "offsetWidth" in element
      ? [propertyOf(html, "offsetWidth"), propertyOf(html, "offsetHeight")]
      : linear
        ? [
            propertyOf(element, "clientWidth") + left - right,
            propertyOf(element, "clientHeight") + top - bottom,
          ]
        : [0, 0];
  const turned = linear && (linear[1] || linear[2]);
  let size: Size = [
    own[0] || (turned ? 0 : bounds.width),
    own[1] || (turned ? 0 : bounds.height),
  ];
  const [a, b, c, d] = linear ?? SAME;
  const unscaled = mapped([a, b, c, d], [0, 0, ...size]);
  const factor = (shown: number, whole: number) => (whole ? shown / whole : 1);
  const scaleX = factor(bounds.width, unscaled[2] - unscaled[0]);
  const scaleY = factor(bounds.height, unscaled[3] - unscaled[1]);
  const map: Linear = [a * scaleX, b * scaleY, c * scaleX, d * scaleY];
  // The boxes of a wrapped inline start from its first line.
  const box = edges(lines[0] || bounds);
  if (lines.length > 1) {
    const line = mapped(inverse(map), box);
    size = [line[2] - line[0], line[3] - line[1]];
  }
  const shown = mapped(map, [0, 0, ...size]);
  return {
    __linear: map,
    __origin: [box[0] - shown[0], box[1] - shown[1]],
    __size: size,
  };
}

/**
 * The shape of one rectangle of an element, or of a text inside it, that an
 * oblique map turns. The bounds of a line at 45 degrees do not tell its size.
 */
export function turnedShape(
  element: PageElement,
  style: CSSStyleDeclaration,
  linear: Linear | null,
  rect: Edges,
  whole: boolean,
): Shape | undefined {
  if (!linear || !oblique(linear)) return undefined;
  if (whole && hasOwnSize(element)) {
    const map = boxMap(element, style, linear);
    return placed(map, [0, 0, ...map.__size]);
  }
  const [a, b, c, d] = linear.map(Math.abs) as [number, number, number, number];
  if (Math.abs(a * d - b * c) < (a * d + b * c) / 20) return undefined;
  const [left, top, right, bottom] = rect;
  const [width, height] = moved(
    inverse([a, b, c, d]),
    [0, 0],
    [(right - left) / 2, (bottom - top) / 2],
  );
  return placed(
    { __linear: linear, __origin: [(left + right) / 2, (top + bottom) / 2] },
    [-width, -height, width, height],
  );
}
