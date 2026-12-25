/**
 * Whether a frame of the canvas shows. The section keeps a hidden frame
 * mounted, so its document stays loaded: a frame that the Frames filter
 * hides, and a live frame while the canvas compares. The other frames of the
 * canvas dim only while the active frame shows, under the
 * [active frame contract](../../../../docs/protocol/mokly-shell-canvas-active-frame.md#dimmed-frames).
 */

import { createContext, useContext, useLayoutEffect } from "react";

import type { StageFrame } from "./canvas_stage_geometry.js";
import { useCanvasComparison } from "./comparison_canvas_context.js";
import type { FrameAway } from "./frame_layout_context.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";

/** Whether the frame that reads it shows on the canvas; true outside one. */
export const CanvasFrameShownContext = createContext(true);

/** The section's frames, each of which reads whether it shows. */
export function withFrameShown(frames: readonly StageFrame[]): StageFrame[] {
  return frames.map((frame) => ({
    ...frame,
    node: (
      <CanvasFrameShownContext value={frame.hidden !== true}>
        {frame.node}
      </CanvasFrameShownContext>
    ),
  }));
}

/**
 * Why the canvas leaves out the frame that reads it, if it does: the Frames
 * filter or the compact layout's pick hides its view, or a comparison takes
 * its place.
 */
export function useFrameAway(plan: {
  hidden?: boolean;
}): FrameAway | undefined {
  const shown = useContext(CanvasFrameShownContext);
  const covered = useCanvasComparison()?.covered ?? false;
  if (plan.hidden) return "other-view";
  return shown && !covered ? undefined : "comparison";
}

/**
 * Refresh the geometry when a frame that was out of sight appears. What the
 * canvas draws over a frame, such as the highlight, does not draw while the
 * frame is out of sight, and a frame can appear without a change of size.
 */
export function useFrameReveal(outOfSight: boolean): void {
  const registry = useOptionalShellFrameRegistry();
  useLayoutEffect(() => {
    if (!outOfSight) return;
    return () => registry?.refreshGeometry();
  }, [outOfSight, registry]);
}
