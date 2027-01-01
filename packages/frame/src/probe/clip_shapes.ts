import { windowOf } from "../dom_methods.js";
import type { PageElement, PageGlobal } from "../page_types.js";

import { boxMap, clipAt, hasOwnSize, type LinearOf } from "./box_maps.js";
import type { Area } from "./clip_areas.js";
import { escapeOf, inlineBox } from "./containing_blocks.js";
import { combineEdges, type Edges } from "./edges.js";
import { boxEdges, rectsOf, type Size } from "./reference_boxes.js";

/** Split CSS arguments outside nested parentheses. */
function split(text: string, separator: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const character of text) {
    if (character === "(") depth++;
    if (character === ")") depth--;
    if (character === separator && !depth) parts.push("");
    else parts[parts.length - 1] += character;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** The bounds of a computed shape in the own pixels of a box of this size. */
function shapeEdges(
  win: PageGlobal,
  shape: string,
  args: string,
  size: Size,
): Edges {
  const pixels = (value: string, base: number): number => {
    const length = value.replace(
      /([-+.\de]+)%/g,
      (_, percent: string) => `${(Number(percent) * base) / 100}px`,
    );
    // A matrix resolves CSS math functions, but only in single precision.
    return /^[-+.\de]+px$/.test(length)
      ? parseFloat(length)
      : new win.DOMMatrix(`translate(${length})`).e;
  };
  const point = ([x, y]: string[]) => [
    pixels(x!, size[0]),
    pixels(y!, size[1]),
  ];

  if (shape === "rect") {
    const [top, right, bottom, left] = split(args, ",").map((value) =>
      value === "auto" ? undefined : parseFloat(value),
    );
    return [left ?? 0, top ?? 0, right ?? size[0], bottom ?? size[1]];
  }
  if (shape === "inset") {
    const sides = split(args.split("round")[0]!, " ");
    const [top, right = top, bottom = top, left = right] = sides;
    const [x, y] = point([left!, top!]);
    const [endX, endY] = point([right!, bottom!]);
    return [x!, y!, size[0] - endX!, size[1] - endY!];
  }
  if (shape === "polygon") {
    const points = split(args, ",")
      .map((pair) => split(pair, " "))
      .filter(([first]) => !/^(nonzero|evenodd|round)$/.test(first!))
      .map(point);
    const [x, y] = [0, 1].map((axis) => points.map((pair) => pair[axis]!));
    return [Math.min(...x!), Math.min(...y!), Math.max(...x!), Math.max(...y!)];
  }
  const values = split(args, " ");
  const at = values.indexOf("at");
  const radii = at < 0 ? values : values.slice(0, at);
  const centre = point(at < 0 ? ["50%", "50%"] : values.slice(at + 1));
  const sides = centre.map((value, axis) => [
    Math.abs(value),
    Math.abs(size[axis]! - value),
  ]);
  const circle = shape === "circle";
  const [x, y] = centre.map((_, axis) => {
    const radius = radii[circle ? 0 : axis] ?? "closest-side";
    const near = circle ? sides.flat() : sides[axis]!;
    if (radius === "closest-side") return Math.min(...near);
    if (radius === "farthest-side") return Math.max(...near);
    return pixels(
      radius,
      circle ? Math.hypot(...size) / Math.SQRT2 : size[axis]!,
    );
  });
  return [centre[0]! - x!, centre[1]! - y!, centre[0]! + x!, centre[1]! + y!];
}

/**
 * The clip at the bounds of the part that `clip-path` and the legacy `clip` leave of an
 * element and all its descendants. `path()`, `shape()`, `url()`, a shape inside
 * an SVG drawing, and a block in several columns give no bounds.
 */
export function clipShape(
  element: PageElement,
  style: CSSStyleDeclaration,
  linearOf: LinearOf,
): Area | null {
  const [path, shape = "inset", args = "0px", box] =
    /^(?:(inset|circle|ellipse|polygon)\((.*)\) ?)?([a-z]+-box)?$/.exec(
      style.clipPath,
    ) ?? [];
  const legacy = escapeOf(style) && /^rect\((.*)\)/.exec(style.clip)?.[1];
  if (
    (!path && !legacy) ||
    style.display === "contents" ||
    !hasOwnSize(element)
  )
    return null;
  // Browsers place the shape of a box in several parts in different ways.
  if (!inlineBox(element, style) && rectsOf(element).length > 1) return null;

  const map = boxMap(element, style, linearOf(element));
  const place = (shape: string, args: string, box?: string): Edges => {
    const [left, top, right, bottom] = boxEdges(style, map.__size, box);
    return shapeEdges(windowOf(element), shape, args, [
      right - left,
      bottom - top,
    ]).map((value, axis) => value + (axis % 2 ? top : left)) as Edges;
  };
  try {
    const clips = [
      ...(path ? [place(shape, args, box)] : []),
      ...(legacy ? [place("rect", legacy)] : []),
    ];
    const clip = clips.reduce((a, b) => combineEdges(a, b));
    if (clip.some(isNaN)) return null;
    // Rounding can leave a sliver of a shape that has no area.
    const [a, b, c, d] = map.__linear;
    return clipAt(
      map,
      (clip[2] - clip[0]) * Math.hypot(a, b) < 0.01 ||
        (clip[3] - clip[1]) * Math.hypot(c, d) < 0.01
        ? [clip[0], clip[1], clip[0], clip[1]]
        : clip,
    );
  } catch {
    // A value that the matrix does not resolve clips nothing.
    return null;
  }
}
