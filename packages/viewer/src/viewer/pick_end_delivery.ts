/** The one owner of the host's `onPickEnd` calls. */

import type { PickEnd, ViewerEvents } from "../host/types.js";

/**
 * Tell the host the end of each pick after the viewer's work that ended it.
 * `Picking` queues an end, and the host hears it at the latest in the next
 * microtask, so a new path that ends a pick needs no code of its own. A step
 * of the bridge that is done, or that reports a failure, delivers it at once.
 * A value that the host throws never enters the viewer's work: it reaches
 * the page as an uncaught error, or the host's own call.
 */
export class PickEndDelivery {
  private readonly ends: (() => void)[] = [];

  constructor(private readonly events: () => ViewerEvents) {}

  /** The callback of this moment hears the end, also when a render follows. */
  queue(end: PickEnd): void {
    const { onPickEnd } = this.events();
    if (!onPickEnd) return;
    this.ends.push(() => onPickEnd(end));
    queueMicrotask(() => this.deliver());
  }

  /** Tell the host an end that waits. A value that it throws stops nothing. */
  deliver(): void {
    try {
      this.deliverToCaller();
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }

  /**
   * Tell the host an end that waits, and throw the value that it throws, for
   * a host call or a teardown whose work is done.
   */
  deliverToCaller(): void {
    this.ends.shift()?.();
  }
}
