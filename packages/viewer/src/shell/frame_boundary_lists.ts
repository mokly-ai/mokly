/**
 * One boundary list of each mounted frame, which the selection outlines and
 * the instance scheduler share. A list measures the whole page, so a reader
 * takes a list that another reader started after the same change, and starts
 * its own only when there is none.
 */

import type { InstanceBoundary, MountedFrame } from "@mokly/frame";

import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { FrameWait } from "./frame_requests.js";
import { untilObsolete } from "./inspection_work.js";

interface BoundaryList {
  /** The place of this list among all lists, from 1. */
  order: number;
  boundaries: Promise<readonly InstanceBoundary[]>;
}

export class FrameBoundaryLists {
  private started = 0;
  private readonly lists = new WeakMap<MountedFrame, BoundaryList>();

  constructor(private readonly registry: ShellFrameRegistry) {}

  /** This moment. Only a list that starts later is newer than it. */
  now = (): number => this.started;

  /**
   * The boundaries of a frame, from a list that started after `since`. No
   * list starts inside this call, so each reader that hears the same event,
   * or that React runs in the same pass, records its moment before the list.
   * `wait` tells how long the reader waits for the boundaries.
   */
  async read(
    session: ShellFrameSession,
    since: number,
    wait: FrameWait = {},
  ): Promise<readonly InstanceBoundary[]> {
    const mounted = await untilObsolete(wait.ended ? [wait.ended] : [], () =>
      adoptedMount(session),
    );
    return this.registry.elements.inspect(
      session,
      () => this.share(mounted, since),
      wait,
    );
  }

  private share(
    mounted: MountedFrame,
    since: number,
  ): Promise<readonly InstanceBoundary[]> {
    const latest = this.lists.get(mounted);
    if (latest && latest.order > since) return latest.boundaries;
    const list: BoundaryList = {
      order: ++this.started,
      boundaries: mounted.listInstanceBoundaries(),
    };
    this.lists.set(mounted, list);
    // A later reader tries again after a failure, such as a full request queue.
    list.boundaries.catch(() => {
      if (this.lists.get(mounted) === list) this.lists.delete(mounted);
    });
    return list.boundaries;
  }
}

/**
 * The mount of a session once its adapter applied the latest usage, because a
 * list from before that has the boxes of the usage that it replaced.
 */
async function adoptedMount(session: ShellFrameSession): Promise<MountedFrame> {
  for (;;) {
    const { ready } = session;
    try {
      const mounted = await ready;
      if (ready === session.ready) return mounted;
    } catch (error) {
      if (ready === session.ready) throw error;
    }
  }
}
