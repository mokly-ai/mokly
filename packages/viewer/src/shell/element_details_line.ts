/**
 * The element-details line of the frame that Inspect lists, for its Selection
 * section: the frame that holds the selection, else the first frame that the
 * canvas draws. The line comes from the rule of the Layers head, one function
 * of the frame's usage and element state, so both places show the same line.
 * It loads until the frame's newest mounted session has its checked map,
 * also before the first read and while a map of another usage revision
 * waits, is unavailable for a frame without element details, and is none for
 * a frame without a session or without ready usage.
 */

import { useCallback, useSyncExternalStore } from "react";

import type { CanvasFramePlan } from "./canvas_frames.js";
import { frameSessions } from "./canvas_selection_frames.js";
import {
  elementDetailsLine,
  type ElementDetailsLine,
} from "./frame_element_details.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import { frameLayersSources } from "./layers_model.js";

export function useElementDetailsLine(
  frame: CanvasFramePlan | undefined,
): ElementDetailsLine {
  const registry = useOptionalShellFrameRegistry();
  // A mount, a replacement, a disposal, and a usage revision change the
  // frame's session, and the element controller publishes each change of a
  // session's state.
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
  const snapshot = useCallback((): ElementDetailsLine => {
    if (!registry || !frame) return undefined;
    const session = frameSessions(registry.values(), [frame]).get(frame.key);
    const { usage, elements } = frameLayersSources(registry, session);
    return elementDetailsLine(usage, elements);
  }, [frame, registry]);
  return useSyncExternalStore(subscribe, snapshot, () => undefined);
}
