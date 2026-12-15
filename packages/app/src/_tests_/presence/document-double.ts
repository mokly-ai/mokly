import { createPresenceRegistry } from "../../presence/registry";
import { ProjectPresence } from "../../presence/store";

import { TestClock, testLive } from "./fixture";

/**
 * The document's presence in a test that renders the project's pages: a test
 * resolves `presence/document.ts` to this module. Each presence runs on the
 * test's clock and on a live client that the test opens, so the registry's
 * grace passes only as the test moves the clock.
 */
export const clock = new TestClock();

/** Each presence that the registry made, in order, with its live client. */
export const made: {
  projectId: string;
  reader: string;
  socket: ReturnType<typeof testLive>;
}[] = [];

export const documentPresence = createPresenceRegistry({
  make: (projectId, reader) => {
    const socket = testLive(clock);
    made.push({ projectId, reader, socket });
    return new ProjectPresence({
      projectId,
      reader,
      clock,
      live: socket.live,
      visible: () => true,
      onVisibilityChange: () => () => undefined,
    });
  },
  later: clock.later,
  graceMs: 10_000,
});
