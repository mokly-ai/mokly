import type { PickTarget } from "../host/types.js";

import { validFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";

function endsPick(error: unknown, session: ShellFrameSession): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "unavailable" ||
      error.code === "invalid-boundary" ||
      (error.code === "limit" && !validFrameUsage(session)))
  );
}

/** An element request can use the same code for invalid markers and a changed page. */
export async function isElementPickRequestError(
  session: ShellFrameSession,
  target: PickTarget,
  error: unknown,
): Promise<boolean> {
  if (!endsPick(error, session)) return false;
  if (
    target === "element" &&
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "invalid-boundary"
  ) {
    // An instance list checks the markers without checking the element map.
    try {
      await session.mounted?.listInstanceBoundaries();
      return false;
    } catch (rangeError) {
      return endsPick(rangeError, session);
    }
  }
  return true;
}
