/**
 * The frames that the canvas selection follows, kept current: the newest
 * mounted session of each frame of the canvas, and the state that the
 * selection reads of each frame. A mount, a replacement, a disposal, and a
 * usage revision change the sessions. The frame of a selected element also
 * gives its element state, so the selection hears each list of its layers.
 * `useFrameSessions` gives the sessions alone, such as for the hover outline
 * of a use case's step frames.
 */

import { useCallback, useMemo, useSyncExternalStore } from "react";

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasFrameState, CanvasSelected } from "./canvas_selection.js";
import { canvasFrameStates, frameSessions } from "./canvas_selection_frames.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

/**
 * The newest mounted session of each frame of a canvas, by the frame's key,
 * kept current. The plans keep their identity between renders.
 */
export function useFrameSessions(
  registry: ShellFrameRegistry | undefined,
  plans: readonly CanvasFramePlan[],
): ReadonlyMap<string, ShellFrameSession> {
  const subscribe = useCallback(
    (listener: () => void) => registry?.subscribe(listener) ?? (() => {}),
    [registry],
  );
  const snapshot = useCallback(() => registry?.snapshot() ?? 0, [registry]);
  const revision = useSyncExternalStore(subscribe, snapshot, () => 0);
  return useMemo(
    () => frameSessions(registry?.values() ?? [], plans),
    // The registry's revision names each change of its sessions.
    [plans, registry, revision],
  );
}

export function useSelectionFrames(
  registry: ShellFrameRegistry | undefined,
  plans: readonly CanvasFramePlan[],
  selected: CanvasSelected | undefined,
): {
  /** The state that the selection reads of each frame, by the frame's key. */
  frames: ReadonlyMap<string, CanvasFrameState>;
  /** The mounted session of each frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
} {
  const sessions = useFrameSessions(registry, plans);
  const element = selected?.kind === "element" ? selected : undefined;
  const elementFrame = element?.frame;
  const elementSession =
    elementFrame === undefined ? undefined : sessions.get(elementFrame);
  const subscribeElements = useCallback(
    (listener: () => void) =>
      registry && elementSession
        ? registry.elements.subscribe(listener)
        : () => {},
    [elementSession, registry],
  );
  const elementSnapshot = useCallback(
    () => elementSession && registry?.elements.getState(elementSession),
    [elementSession, registry],
  );
  const elementState = useSyncExternalStore(
    subscribeElements,
    elementSnapshot,
    () => undefined,
  );
  const selectedElement = element?.element;
  const frames = useMemo(
    () =>
      canvasFrameStates(
        plans,
        sessions,
        elementFrame === undefined || selectedElement === undefined
          ? undefined
          : {
              frame: elementFrame,
              element: selectedElement,
              state: elementState,
            },
      ),
    [plans, sessions, elementFrame, selectedElement, elementState],
  );
  return { frames, sessions };
}
