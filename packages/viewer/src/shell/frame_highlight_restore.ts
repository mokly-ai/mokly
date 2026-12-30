/** The return of an earlier highlight after a newer operation failed. */

import { FrameError } from "@mokly/frame/internal";

import type { ShellHighlightModes } from "./frame_highlight_modes.js";
import type { ShellInspectionClaim } from "./frame_inspection_types.js";
import {
  captureFrame,
  currentFrameCapture,
  frameHasInstance,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/**
 * Give the frames of the highlight of `claim` their modes again. A usage
 * update can have changed a frame since, so each frame first takes its new
 * usage, and the highlight does not come back when an instance is gone.
 */
export async function restoreHighlight(
  registry: ShellFrameRegistry,
  highlightModes: ShellHighlightModes,
  claim: ShellInspectionClaim,
  check: () => void,
): Promise<void> {
  check();
  const again = () => restoreHighlight(registry, highlightModes, claim, check);
  const holds = (session: ShellFrameSession) =>
    registry.values().includes(session);
  const shown = [...highlightModes.framesOf(claim)];
  const frames = shown.filter(([session]) => holds(session));
  // A host's highlight ends when one of its frames leaves. Highlight
  // components goes on with the other frames.
  if (claim.kind === "highlight" && frames.length < shown.length)
    throw new FrameError("disposed");
  const captures = frames.map(([session]) => captureFrame(session));
  const current = () =>
    captures.every((capture) => currentFrameCapture(registry, capture));
  try {
    await Promise.all(frames.map(([session]) => session.ready));
  } catch (error) {
    // A frame that left, or that newer usage reached, failed nothing.
    if (current()) throw error;
  }
  if (!current()) return again();
  if (
    frames.some(([session, keys]) =>
      keys.some((key) => !frameHasInstance(session, key)),
    )
  )
    throw new FrameError("missing-instance");
  await highlightModes.restore(claim, check, holds);
  if (!current()) await again();
}
