import type { Box } from "../frame_adapter.js";

/** Viewport rectangles use edge tuples to share clipping across both measurers. */
export type Edges = [left: number, top: number, right: number, bottom: number];
export const edges = (rect: DOMRect): Edges => [
  rect.left,
  rect.top,
  rect.right,
  rect.bottom,
];
export const viewport = (doc: Document): Edges => {
  const root = doc.scrollingElement;
  return root
    ? [0, 0, root.clientWidth, root.clientHeight]
    : [0, 0, doc.defaultView!.innerWidth, doc.defaultView!.innerHeight];
};

/** The visible client area and the factor from scroll pixels to viewport pixels. */
export function scrollport(
  doc: Document,
  element: Element,
  style: CSSStyleDeclaration,
): { bounds: Edges; scaleX: number; scaleY: number } | undefined {
  if (element === doc.scrollingElement)
    return { bounds: viewport(doc), scaleX: 1, scaleY: 1 };

  const hasOffsets = "offsetWidth" in element;
  if (
    style.display === "contents" ||
    style.display === "none" ||
    (style.display === "inline" && hasOffsets)
  )
    return undefined;

  const rect = element.getBoundingClientRect();
  const { clientLeft, clientTop, clientWidth, clientHeight } = element;
  if (!hasOffsets && !clientWidth && !clientHeight)
    return { bounds: edges(rect), scaleX: 1, scaleY: 1 };

  const offsetWidth = hasOffsets ? element.offsetWidth : undefined;
  const offsetHeight =
    "offsetHeight" in element ? element.offsetHeight : undefined;
  const scaleX =
    typeof offsetWidth === "number" && offsetWidth > 0
      ? rect.width / offsetWidth
      : 1;
  const scaleY =
    typeof offsetHeight === "number" && offsetHeight > 0
      ? rect.height / offsetHeight
      : 1;
  const left = rect.left + clientLeft * scaleX;
  const top = rect.top + clientTop * scaleY;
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

export const combineEdges = (a: Edges, b: Edges, union = false): Edges =>
  a.map((value, axis) =>
    (axis < 2 === union ? Math.min : Math.max)(value, b[axis]!),
  ) as Edges;

/** Fixed descendants escape overflow until their actual containing block. */
const fixedContainer = (style: CSSStyleDeclaration): boolean =>
  containingBlockStyles.some(
    (property) =>
      (!!style[property] && style[property] !== "none") ||
      style.willChange?.includes(property),
  ) ||
  (!!style.backdropFilter && style.backdropFilter !== "none") ||
  /(paint|layout|strict|content)/.test(style.contain) ||
  style.contentVisibility === "auto";
const containingBlockStyles = [
  "transform",
  "translate",
  "rotate",
  "scale",
  "perspective",
  "filter",
] as const;

function overflowBounds(
  doc: Document,
  element: Element,
  style: CSSStyleDeclaration,
  bounds: Edges,
): Edges | null {
  const paint = /(paint|strict|content)/.test(style.contain);
  const overflow = /(hidden|clip|scroll|auto)/;
  const clipX = paint || overflow.test(style.overflowX);
  const clipY = paint || overflow.test(style.overflowY);
  if (!clipX && !clipY) return null;
  const port = scrollport(doc, element, style)?.bounds;
  return port
    ? [
        clipX ? port[0] : bounds[0],
        clipY ? port[1] : bounds[1],
        clipX ? port[2] : bounds[2],
        clipY ? port[3] : bounds[3],
      ]
    : null;
}

type ClipEntry = {
  readonly style: CSSStyleDeclaration;
  readonly descendants: [normal?: Edges, fixedBelow?: Edges];
  overflow?: Edges | null;
  own?: Edges;
  hiddenByStyle?: boolean;
};

const invisible = (style: CSSStyleDeclaration): boolean =>
  style.visibility !== "visible" || style.opacity === "0";

/** Read ancestor clips once for all boxes in one measurement. */
export function nodeClipper(doc: Document, bounds: Edges) {
  const win = doc.defaultView!;
  const entries = new Map<Element, ClipEntry>();
  const hidden: Edges = [bounds[0], bounds[1], bounds[0], bounds[1]];
  const entryFor = (element: Element): ClipEntry => {
    let entry = entries.get(element);
    if (!entry) {
      entry = { style: win.getComputedStyle(element), descendants: [] };
      entries.set(element, entry);
    }
    return entry;
  };
  const hiddenByStyle = (element: Element): boolean => {
    const pending: ClipEntry[] = [];
    let hidden = false;
    for (
      let current: Element | null = element;
      current;
      current = current.parentElement
    ) {
      const entry = entryFor(current);
      if (entry.hiddenByStyle !== undefined) {
        hidden = entry.hiddenByStyle;
        break;
      }
      pending.push(entry);
      if (invisible(entry.style)) {
        hidden = true;
        break;
      }
    }
    for (const entry of pending) entry.hiddenByStyle = hidden;
    return hidden;
  };
  const ancestorClip = (start: Element | null, fixed: boolean): Edges => {
    const pending: [ClipEntry, 0 | 1, Edges | null][] = [];
    let clip = bounds;
    for (let element = start; element; element = element.parentElement) {
      const entry = entryFor(element);
      const index = fixed ? 1 : 0;
      const known = entry.descendants[index];
      if (known) {
        clip = known;
        break;
      }
      if (invisible(entry.style)) {
        clip = entry.descendants[index] = hidden;
        break;
      }
      const escaped = fixed && !fixedContainer(entry.style);
      if (!escaped && entry.overflow === undefined)
        entry.overflow = overflowBounds(doc, element, entry.style, bounds);
      pending.push([entry, index, escaped ? null : entry.overflow!]);
      fixed = escaped || entry.style.position === "fixed";
    }
    for (const [entry, index, overflow] of pending.reverse()) {
      if (overflow) clip = combineEdges(clip, overflow);
      entry.descendants[index] = clip;
    }
    return clip;
  };
  const clip = (node: Node): Edges => {
    if (node.nodeType !== 1) return ancestorClip(node.parentElement, false);
    const entry = entryFor(node as Element);
    return (entry.own ??= invisible(entry.style)
      ? hidden
      : ancestorClip(node.parentElement, entry.style.position === "fixed"));
  };
  return { clip, hiddenByStyle };
}

/** Clip one node in the host page to its supplied bounds and ancestors. */
export function clipNode(node: Node, bounds: Edges): Edges {
  return nodeClipper(node.ownerDocument!, bounds).clip(node);
}
