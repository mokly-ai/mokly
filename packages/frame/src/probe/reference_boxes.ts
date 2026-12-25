import { edges, type Edges } from "./edges.js";

export type BoxScale = readonly [x: number, y: number];

/** The factors from an element's own pixels to viewport pixels. */
export function boxScale(element: Element, rect: DOMRect): BoxScale {
  const factor = (size: number, own: unknown) =>
    typeof own === "number" && own > 0 ? size / own : 1;
  const { offsetWidth, offsetHeight } = element as Partial<HTMLElement>;
  return [factor(rect.width, offsetWidth), factor(rect.height, offsetHeight)];
}

/** The viewport edges of the box that CSS names, or of the border box. */
export function boxEdges(
  element: Element,
  style: CSSStyleDeclaration,
  name = "border-box",
): Edges {
  const rect = element.getBoundingClientRect();
  const scale = boxScale(element, rect);
  const width = (property: string) =>
    parseFloat(style.getPropertyValue(property)) || 0;
  return edges(rect).map((edge, axis) => {
    const side = ["left", "top", "right", "bottom"][axis]!;
    let inset = 0;
    if (name === "margin-box") inset = -width(`margin-${side}`);
    if (/padding|content|fill/.test(name))
      inset = width(`border-${side}-width`);
    if (/content|fill/.test(name)) inset += width(`padding-${side}`);
    return edge + (axis < 2 ? inset : -inset) * scale[axis % 2]!;
  }) as Edges;
}
