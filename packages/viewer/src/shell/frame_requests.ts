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

interface FrameLoad {
  /** The running requests, each with the signals that end the waits for it. */
  running: Map<Promise<unknown>, Set<AbortSignal>>;
  /** The waits for a request to settle, while too many run for nobody. */
  blocked: Set<() => void>;
}

export class FrameRequests {
  private readonly loads = new WeakMap<ShellFrameSession, FrameLoad>();

  /** The answer of `request`, or `ObsoleteInspection` once the wait ends. */
  async run<T>(
    session: ShellFrameSession,
    request: () => Promise<T>,
    ended: AbortSignal | undefined,
  ): Promise<T> {
    const { signal } = session.controller;
    const load: FrameLoad = this.loads.get(session) ?? {
      running: new Map(),
      blocked: new Set(),
    };
    this.loads.set(session, load);
    const { blocked, running } = load;
    if (ended)
      while (leftRequests(load) >= LEFT_LIMIT)
        await nextSettled(blocked, [signal, ended]);
    return untilObsolete(ended ? [signal, ended] : [signal], () => {
      const sent = request();
      const waits = running.get(sent);
      if (waits) waits.add(ended ?? signal);
      else {
        running.set(sent, new Set([ended ?? signal]));
        const settled = () => {
          running.delete(sent);
          for (const wake of blocked) wake();
        };
        sent.then(settled, settled);
      }
      return sent;
    });
  }
}

/** How many running requests nobody waits for. Callers can share a request. */
function leftRequests({ running }: FrameLoad): number {
  return [...running.values()].filter((waits) =>
    [...waits].every(({ aborted }) => aborted),
  ).length;
}

/** Wait until a request settles. An ended wait leaves nothing behind. */
async function nextSettled(
  blocked: Set<() => void>,
  signals: readonly AbortSignal[],
): Promise<void> {
  let wake = () => {};
  try {
    await untilObsolete(
      signals,
      () =>
        new Promise<void>((resolve) => {
          wake = resolve;
          blocked.add(wake);
        }),
    );
  } finally {
    blocked.delete(wake);
  }
}
