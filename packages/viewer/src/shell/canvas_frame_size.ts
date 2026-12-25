/**
 * The nominal size of a component's frame on the canvas. A component frame
 * holds its document at the size that its content needs, which the frame's
 * adapter measures once after each load of the document. Until then, and
 * when the adapter cannot measure the content, it holds the size of a
 * desktop frame.
 */

import type { Box, MountedFrame } from "@mokly/frame";

import type { CanvasFramePlan } from "./canvas_frames.js";

/** A frame's nominal width and height in CSS pixels. */
export interface CanvasFrameSize {
  height: number;
  width: number;
}

/** The size of a desktop frame on the canvas. */
export const DESKTOP_FRAME_SIZE: CanvasFrameSize = Object.freeze({
  height: 800,
  width: 1280,
});

/** The size of a mobile frame on the canvas. */
export const MOBILE_FRAME_SIZE: CanvasFrameSize = Object.freeze({
  height: 844,
  width: 390,
});

/**
 * A component frame's size from the box of its document's content, in
 * document coordinates: the document's own size, which holds the box with
 * the same margin on its far edges as on its near edges and can hold a
 * fraction of a pixel. The frame's size tag rounds it. Without a box, as
 * from an adapter that cannot measure the content, the frame takes the
 * desktop size.
 */
export function componentFrameSize(box?: Box | null): CanvasFrameSize {
  if (!box) return DESKTOP_FRAME_SIZE;
  return {
    height: Math.max(1, box.y * 2 + box.height),
    width: Math.max(1, box.x * 2 + box.width),
  };
}

/** The measured sizes of component frames, by the key of each frame. */
export type MeasuredFrameSizes = Readonly<Record<string, CanvasFrameSize>>;

/** The nominal size of a frame, by its kind and its measured size. */
export function nominalFrameSize(
  plan: Pick<CanvasFramePlan, "key" | "kind"> | undefined,
  measured: MeasuredFrameSizes,
): CanvasFrameSize {
  if (plan?.kind === "desktop") return DESKTOP_FRAME_SIZE;
  if (plan?.kind === "mobile") return MOBILE_FRAME_SIZE;
  return (plan && measured[plan.key]) ?? componentFrameSize();
}

/**
 * Whether a frame holds its nominal size, which a component's load measures,
 * or which its failed first load leaves as it is.
 */
export function frameSized(
  plan: Pick<CanvasFramePlan, "key" | "kind"> | undefined,
  measured: MeasuredFrameSizes,
): boolean {
  return plan?.kind !== "component" || measured[plan.key] !== undefined;
}

/**
 * The size of a component frame from one measurement of its mounted
 * document's content. An adapter without the measurement, a failed
 * measurement, and a document without content give the desktop size.
 */
export async function measuredFrameSize(
  mounted: Pick<MountedFrame, "contentBox">,
): Promise<CanvasFrameSize> {
  try {
    return componentFrameSize(await mounted.contentBox?.());
  } catch {
    return componentFrameSize();
  }
}
