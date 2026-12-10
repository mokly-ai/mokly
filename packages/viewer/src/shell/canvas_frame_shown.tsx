/**
 * Whether a frame of the canvas shows. The section keeps a hidden frame
 * mounted, so its document stays loaded: a frame that the Frames filter
 * hides, and a live frame while the canvas compares. The other frames of the
 * canvas dim only while the active frame shows, under the
 * [active frame contract](../../../../docs/protocol/mokly-shell-canvas-active-frame.md#dimmed-frames).
 */

import { createContext } from "react";

import type { CanvasSectionFrame } from "@mokly/ui/canvas-section";

/** Whether the frame that reads it shows on the canvas; true outside one. */
export const CanvasFrameShownContext = createContext(true);

/** The section's frames, each of which reads whether it shows. */
export function withFrameShown(
  frames: readonly CanvasSectionFrame[],
): CanvasSectionFrame[] {
  return frames.map((frame) => ({
    ...frame,
    node: (
      <CanvasFrameShownContext value={frame.hidden !== true}>
        {frame.node}
      </CanvasFrameShownContext>
    ),
  }));
}
