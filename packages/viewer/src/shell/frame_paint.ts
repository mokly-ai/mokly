/** The paint of a canvas frame's live element, under `frame_elements.ts`. */

import { useEffect } from "react";

import type { ShellFrameStatus } from "./frame_session_usage.js";
import type { FrameElement } from "./frame_standby_record.js";

/**
 * Follow the load of the live element from the status of its session: a
 * ready page has painted two animation frames later, and a page that fails
 * or that the frame cannot show has failed. A new mount of the element sets
 * its state back to loading, in `frame_mount_hook.ts`.
 */
export function useLivePaint(
  live: FrameElement,
  status: ShellFrameStatus,
  changed: () => void,
): void {
  useEffect(() => {
    if (status === "loading" || live.state === "painted") return;
    if (status !== "ready") {
      if (live.state === "failed") return;
      live.state = "failed";
      changed();
      return;
    }
    live.state = "ready";
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (live.state !== "ready") return;
        live.state = "painted";
        changed();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [changed, live, status]);
}
