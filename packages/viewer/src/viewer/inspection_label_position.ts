import type { Box } from "@mokly/frame";

import {
  drawnArea,
  frameDrawing,
  LABEL_OFFSET,
} from "../shell/highlight_label_places.js";

/**
 * The place of an element label in a layer whose top-left corner stands at
 * `origin`: 22px above the top edge of the element's first box, at that
 * box's left edge, under the label rule. No clamp holds the label at the
 * layer's top edge, so a label whose place lies beyond that edge leaves the
 * view with its box. Element labels do not move below their boxes.
 */
export function inspectionLabelPosition(
  frame: HTMLIFrameElement,
  box: Box,
  origin: Pick<DOMRect, "left" | "top">,
): { left: number; top: number } | undefined {
  const drawing = frameDrawing(frame, origin);
  if (!drawing) return undefined;
  const area = drawnArea(drawing, box);
  return { left: area.left, top: area.top - LABEL_OFFSET };
}
