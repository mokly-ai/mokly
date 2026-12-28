import type { CanvasFrameSpec } from "./frames.js";

/**
 * A stage's frames while each page is late: not ready one second after its
 * load started. Between two screens, a frame keeps the page of the frame at
 * its place on the previous stage, which has the same id. A frame with no
 * match there, and every frame of a first page load, holds no page.
 */
export function lateFrames(
  frames: readonly CanvasFrameSpec[],
  previous: readonly CanvasFrameSpec[] = [],
): CanvasFrameSpec[] {
  return frames.map((frame) => ({
    ...frame,
    content: previous.find(({ id }) => id === frame.id)?.content ?? null,
    late: true,
  }));
}

/**
 * How a late frame draws: it keeps its earlier page, or it holds none.
 */
export function lateState(
  frame: CanvasFrameSpec,
): "empty" | "kept" | undefined {
  if (!frame.late) return undefined;
  return frame.content === null ? "empty" : "kept";
}

/**
 * The stage's one status for a screen reader while a shown frame is late.
 * The notes in the frames are pictures of it, so four frames do not announce
 * the same words four times.
 */
export function LateStatus({ frames }: { frames: readonly CanvasFrameSpec[] }) {
  return frames.some(({ late }) => late) ? (
    <p className="cv-stage-status" role="status">
      Loading preview…
    </p>
  ) : null;
}
