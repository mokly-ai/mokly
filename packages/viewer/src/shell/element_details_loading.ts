/**
 * Whether the element details of the frame that Inspect lists still load:
 * the frame that holds the selection, else the first frame that the canvas
 * draws. They load while the element state of the frame's newest mounted
 * session is pending, from the frame's first show in Inspect or a later read
 * of its map until the read and the runtime check after it settle.
 */

import { useCallback, useSyncExternalStore } from "react";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { frameSessions } from "./canvas_selection_frames.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";

export function useElementDetailsLoading(
  frame: CanvasFramePlan | undefined,
): boolean {
  const registry = useOptionalShellFrameRegistry();
  // A mount, a replacement or a disposal changes the frame's session, and
  // the element controller publishes each change of a session's state.
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!registry) return () => {};
      const sessions = registry.subscribe(listener);
      const elements = registry.elements.subscribe(listener);
      return () => {
        sessions();
        elements();
      };
    },
    [registry],
  );
  const snapshot = useCallback(() => {
    if (!registry || !frame) return false;
    const session = frameSessions(registry.values(), [frame]).get(frame.key);
    return (
      session !== undefined &&
      registry.elements.getState(session).kind === "pending"
    );
  }, [frame, registry]);
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
