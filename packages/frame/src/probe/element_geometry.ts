import type { InstanceBoxModel } from "../frame_adapter.js";

import {
  boundedBox,
  boundedPixel,
  edges,
  scrollport,
  type Edges,
} from "./clipping.js";

export function measureBoxModel(element: Element): InstanceBoxModel | null {
  if (!element.getClientRects().length) return null;
  const rect = element.getBoundingClientRect();
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  const sides = (border: boolean) => {
    const widths = (["Top", "Right", "Bottom", "Left"] as const).map((side) => {
      const property = border
        ? (`border${side}Width` as const)
        : (`padding${side}` as const);
      return boundedPixel(parseFloat(style[property]));
    });
    return {
      top: widths[0]!,
      right: widths[1]!,
      bottom: widths[2]!,
      left: widths[3]!,
    };
  };
  return {
    box: boundedBox(rect.left, rect.top, rect.width, rect.height),
    border: sides(true),
    padding: sides(false),
  };
}

function nearest(rect: Edges, bounds: Edges, axis: 0 | 1): number {
  const start = rect[axis] - bounds[axis];
  const end = rect[axis + 2]! - bounds[axis + 2]!;
  return start < 0 && end > 0 ? 0 : Math.min(0, start) || Math.max(0, end);
}

/** Measure again after each inner container scrolls. */
export function scrollFirstBox(
  doc: Document,
  first: () => DOMRect | undefined,
  parent: Element | null,
): void {
  const win = doc.defaultView!;
  for (; parent?.nodeType === 1; parent = parent.parentElement) {
    const box = first();
    if (!box) return;
    const port = scrollport(doc, parent, win.getComputedStyle(parent));
    if (!port) continue;
    const rect = edges(box);
    const { bounds, scaleX, scaleY } = port;
    parent.scrollBy(
      scaleX ? nearest(rect, bounds, 0) / scaleX : 0,
      scaleY ? nearest(rect, bounds, 1) / scaleY : 0,
    );
  }
}
