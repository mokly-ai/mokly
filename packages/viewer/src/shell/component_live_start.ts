/**
 * The host's live start over a stored source: the Props form over the stored
 * frames holds each edit while the host starts a Serve, and the held edits
 * render once the live source installs.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";

import type { ViewerLiveStart } from "../host/live_source.js";

import type { LiveEditingStart } from "./data_context.js";
import type { LiveEditingStatus } from "./data_descriptor.js";

/** The host's live start, which the embedded viewer passes to its shell. */
export const LiveStartContext = createContext<ViewerLiveStart | undefined>(
  undefined,
);

/** How editing stands: Serve's own start, or the host's when it is unavailable. */
export type EditingStatus = LiveEditingStatus | "unavailable";

/** What the Props form does with an edit over the stored frames. */
export interface HeldEdits {
  /** Whether edits wait for the live source: the form edits, and nothing renders. */
  holds: boolean;
  /** The start of editing that the form shows, when the host's start failed. */
  start: LiveEditingStart | undefined;
  /** The status of editing, while no live capability is installed. */
  editing: EditingStatus | undefined;
  /** The note of the saved props while the host's start is unavailable. */
  reason: string | undefined;
  /** Ask the host to start, once for each idle start. */
  request(): void;
}

function editingStatus(
  state: ViewerLiveStart["state"] | undefined,
): EditingStatus | undefined {
  if (state === undefined) return undefined;
  if (state === "unavailable" || state === "failed") return state;
  return "ready";
}

/**
 * Follow the host's live start while no live capability is installed. A
 * start that becomes unavailable drops the held edits through `drop`.
 */
export function useHeldEdits(installed: boolean, drop: () => void): HeldEdits {
  const live = useContext(LiveStartContext);
  const shown = installed ? undefined : live;
  const latest = useRef(shown);
  latest.current = shown;
  const asked = useRef(false);
  const state = shown?.state;
  const reason = state === "unavailable" ? shown?.reason : undefined;
  useEffect(() => {
    if (state !== "idle") asked.current = false;
    if (state === "unavailable") drop();
  }, [drop, state]);
  const request = useCallback(() => {
    const current = latest.current;
    if (current?.state !== "idle" || asked.current) return;
    asked.current = true;
    current.start();
  }, []);
  return useMemo(
    () => ({
      holds: state === "idle" || state === "starting",
      start:
        state === "failed"
          ? { status: "failed", retry: () => latest.current?.start() }
          : undefined,
      editing: editingStatus(state),
      reason,
      request,
    }),
    [reason, request, state],
  );
}
