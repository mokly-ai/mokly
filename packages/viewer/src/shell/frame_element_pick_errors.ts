import { validFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";

/**
 * Whether a frame request's error ends an active pick: the frame's usage or
 * markers stopped being valid, or a box limit of usage that is not valid.
 * An element request meets the same usage and marker check as an instance
 * request, so one rule covers both targets.
 */
export function isPickRequestError(
  session: ShellFrameSession,
  error: unknown,
): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "unavailable" ||
      error.code === "invalid-boundary" ||
      (error.code === "limit" && !validFrameUsage(session)))
  );
}
