import type { Box } from "@mokly/frame";

export function inspectionLabelPosition(
  frame: HTMLIFrameElement,
  box: Box,
  origin: Pick<DOMRect, "left" | "top">,
): { left: number; top: number } | undefined {
  if (
    !frame.getClientRects().length ||
    !frame.offsetWidth ||
    !frame.offsetHeight
  )
    return;
  const rectangle = frame.getBoundingClientRect();
  const scaleX = rectangle.width / frame.offsetWidth;
  const scaleY = rectangle.height / frame.offsetHeight;
  const left = rectangle.left + (box.x + frame.clientLeft) * scaleX;
  const top = rectangle.top + (box.y + frame.clientTop) * scaleY;
  return {
    left: left - origin.left,
    top: Math.max(0, top - origin.top - 22),
  };
}
