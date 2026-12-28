/** Clip immediate frames to the host viewport and their actual ancestors. */

import {
  clipNode,
  intersectRectangles,
  type CoordinateRect,
} from "@mokly/frame/internal";

function clipAncestors(
  box: CoordinateRect,
  node: Node,
): CoordinateRect | undefined {
  const [left, top, right, bottom] = clipNode(node, [
    box.left,
    box.top,
    box.right,
    box.bottom,
  ]);
  return intersectRectangles(box, { left, top, right, bottom });
}
export function visibleFrameBox(
  frame: HTMLIFrameElement,
): CoordinateRect | undefined {
  const win = frame.ownerDocument.defaultView!;
  const bounds = frame.getBoundingClientRect();
  const viewport = intersectRectangles(bounds, {
    left: 0,
    top: 0,
    right: win.innerWidth,
    bottom: win.innerHeight,
  });
  return viewport ? clipAncestors(viewport, frame) : undefined;
}

/** Whether the part of a frame that shows holds a point of the page. */
export function framePartHolds(
  frame: HTMLIFrameElement,
  { x, y }: { x: number; y: number },
): boolean {
  const box = visibleFrameBox(frame);
  return (
    box !== undefined &&
    x >= box.left &&
    x <= box.right &&
    y >= box.top &&
    y <= box.bottom
  );
}
