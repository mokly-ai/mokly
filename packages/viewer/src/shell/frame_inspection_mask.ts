/**
 * Mask geometry from the same authenticated boundary snapshot as labels. Every
 * highlight's mask over a frame, Highlight components and a host's instance
 * or element highlight, takes its geometry here, and each leaves the areas of
 * the marks of the canvas selection and of the hover outline clear of its
 * scrim, so they read as drawn.
 */

import type { Box, InstanceBoundary } from "@mokly/frame";
import type { HighlightMaskPlacement } from "@mokly/ui/highlight-mask";

import { visibleFrameBox } from "./component_geometry.js";
import type { ShellFrameSession } from "./frame_registry.js";
import type { Area } from "./highlight_label_places.js";

export interface FrameInspectionMask {
  boxes: readonly Box[];
  /** The areas that the scrim leaves clear, in the mask's own coordinates. */
  clear: readonly Box[];
  generation: number;
  height: number;
  placement: HighlightMaskPlacement;
  width: number;
}

/** Translate frame-relative boxes and clip the drawing to the visible frame. */
export function frameInspectionMask(
  session: ShellFrameSession,
  boundaries: readonly InstanceBoundary[],
  keys: readonly string[],
  origin?: Pick<DOMRect, "left" | "top">,
  clear: readonly Area[] = [],
): FrameInspectionMask | undefined {
  const boxes = boundaries
    .filter(({ key }) => keys.includes(key))
    .flatMap(({ ranges }) => ranges.flatMap((range) => range.boxes));
  return frameHighlightMask(session, boxes, origin, clear);
}

/**
 * Draw the same mask for measured instance or element boxes, with `clear`,
 * the areas in CSS pixels from the viewport that its scrim leaves clear. An
 * area that misses the mask's area cuts nothing, so the mask leaves it out.
 */
export function frameHighlightMask(
  session: ShellFrameSession,
  boxes: readonly Box[],
  origin?: Pick<DOMRect, "left" | "top">,
  clear: readonly Area[] = [],
): FrameInspectionMask | undefined {
  const frame = session.element;
  if (
    !frame.getClientRects().length ||
    !frame.offsetWidth ||
    !frame.offsetHeight
  )
    return;
  const visible = visibleFrameBox(frame);
  const rectangle = frame.getBoundingClientRect();
  const left = visible?.left ?? rectangle.left;
  const top = visible?.top ?? rectangle.top;
  const scaleX = rectangle.width / frame.offsetWidth;
  const scaleY = rectangle.height / frame.offsetHeight;
  const width = visible ? visible.right - visible.left : 0;
  const height = visible ? visible.bottom - visible.top : 0;
  return {
    boxes: boxes.map((box) => ({
      x: rectangle.left + (box.x + frame.clientLeft) * scaleX - left,
      y: rectangle.top + (box.y + frame.clientTop) * scaleY - top,
      width: box.width * scaleX,
      height: box.height * scaleY,
    })),
    clear: clear.flatMap((area) =>
      area.right > left &&
      area.left < left + width &&
      area.bottom > top &&
      area.top < top + height
        ? [
            {
              x: area.left - left,
              y: area.top - top,
              width: area.right - area.left,
              height: area.bottom - area.top,
            },
          ]
        : [],
    ),
    generation: session.generation,
    height,
    placement: {
      expanded: false,
      hidden: !visible,
      left: left - (origin?.left ?? 0),
      top: top - (origin?.top ?? 0),
      position: origin ? "absolute" : "fixed",
      viewport: session.identity.viewport,
    },
    width,
  };
}
