import { liveClient } from "../data/live-client";

import type { PresenceClock } from "./outbox";
import { createPresenceRegistry } from "./registry";
import { ProjectPresence } from "./store";

/** The browser's time: animation frames for sends, timers for waits. */
const browserClock: PresenceClock = {
  now: () => performance.now(),
  frame: (run) => {
    const frame = requestAnimationFrame(() => run());
    return () => cancelAnimationFrame(frame);
  },
  later: (delayMs, run) => {
    const timer = setTimeout(run, delayMs);
    return () => clearTimeout(timer);
  },
};

/**
 * How long a project's presence outlives its last holder: long enough for an
 * address that passes through another route to come back to the project.
 */
const graceMs = 10_000;

/** The document's presence for each project and reader. */
export const documentPresence = createPresenceRegistry({
  make: (projectId, reader) =>
    new ProjectPresence({
      projectId,
      reader,
      live: liveClient,
      clock: browserClock,
      visible: () => document.visibilityState === "visible",
      onVisibilityChange: (update) => {
        document.addEventListener("visibilitychange", update);
        return () => document.removeEventListener("visibilitychange", update);
      },
    }),
  later: browserClock.later,
  graceMs,
});
