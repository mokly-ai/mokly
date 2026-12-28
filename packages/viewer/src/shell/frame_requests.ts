/**
 * The waits of the viewer on the requests of its mounted frames. A custom
 * adapter can settle a request late, or never, so each wait ends when its
 * frame leaves or when its caller no longer needs the answer. The request
 * itself still runs in the frame. So a frame with `LEFT_LIMIT` such requests
 * starts no further one until one settles. That keeps free the limited
 * request slots of a slow frame, such as while a held key moves the selection.
 */

import type { ShellFrameSession } from "./frame_registry.js";
import { untilObsolete } from "./inspection_work.js";

/** What a caller says of its wait for a frame's answer. */
export interface FrameWait {
  /** Whether the caller still waits, so that an error can end a pick. */
  held?: (() => boolean) | undefined;
  /** Ends the wait once newer work of the caller replaces it. */
  ended?: AbortSignal;
}

/** How many requests that nobody waits for can run in one frame. */
const LEFT_LIMIT = 4;

export class FrameRequests {
  /** The running requests of each frame, with the signal that ends their wait. */
  private readonly running = new WeakMap<
    ShellFrameSession,
    Map<Promise<unknown>, AbortSignal>
  >();

  /** The answer of `request`, or `ObsoleteInspection` once the wait ends. */
  async run<T>(
    session: ShellFrameSession,
    request: () => Promise<T>,
    ended: AbortSignal | undefined,
  ): Promise<T> {
    const { signal } = session.controller;
    if (!ended) return untilObsolete([signal], request);
    const running =
      this.running.get(session) ?? new Map<Promise<unknown>, AbortSignal>();
    this.running.set(session, running);
    for (;;) {
      const left = [...running].flatMap(([sent, { aborted }]) =>
        aborted ? [sent] : [],
      );
      if (left.length < LEFT_LIMIT) break;
      await untilObsolete([signal, ended], () =>
        Promise.race(left).catch(() => undefined),
      );
    }
    return untilObsolete([signal, ended], () => {
      const sent = request();
      const settled = () => running.delete(sent);
      running.set(sent, ended);
      sent.then(settled, settled);
      return sent;
    });
  }
}
