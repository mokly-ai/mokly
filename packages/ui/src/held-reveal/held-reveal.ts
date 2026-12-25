/**
 * One request to scroll a scroller, such as to a new selection, that waits
 * until the scroller has a box. A scroller that hides, such as in a closed
 * sheet or a tab that is not selected, has no box, so a scroll then moves
 * nothing. The scroller's owner makes each request here: it is served at once
 * where the scroller has a box, and otherwise when the scroller gets one,
 * before the browser paints it. Each request is served once, and a new one
 * takes the place of a request that still waits, so only the last one scrolls.
 */

import { useLayoutEffect, useState, type RefObject } from "react";

/** The one request that a scroller holds. */
export interface HeldReveal {
  /** Drop the request that waits, if any. */
  cancel(): void;
  /**
   * Call `serve`, which scrolls, once the scroller has a box: now, or when it
   * gets one. It takes the place of a request that waits. Call it from an
   * effect or an event, when the scroller holds what `serve` scrolls to.
   */
  request(serve: () => void): void;
}

class ScrollerReveal implements HeldReveal {
  private observer: ResizeObserver | undefined;
  private serve: (() => void) | undefined;

  constructor(private readonly scroller: RefObject<HTMLElement | null>) {}

  cancel(): void {
    this.serve = undefined;
    this.release();
  }

  request(serve: () => void): void {
    this.serve = serve;
    this.settle();
  }

  /** Serve the request that waits, or observe the scroller until it has a box. */
  settle(): void {
    const serve = this.serve;
    const scroller = this.scroller.current;
    if (!serve || !scroller) return;
    if (scroller.clientHeight > 0) {
      this.cancel();
      serve();
      return;
    }
    if (this.observer || typeof ResizeObserver === "undefined") return;
    this.observer = new ResizeObserver(() => this.settle());
    this.observer.observe(scroller);
  }

  /** Stop the observer, and keep a request that waits. */
  release(): void {
    this.observer?.disconnect();
    this.observer = undefined;
  }
}

/**
 * The one request that `scroller` holds, the same object at each render. The
 * unmount stops its observer.
 */
export function useHeldReveal(
  scroller: RefObject<HTMLElement | null>,
): HeldReveal {
  const [held] = useState(() => new ScrollerReveal(scroller));
  // Each commit looks again at a request that waits, for a scroller that
  // mounts after it, and for effects that React runs again after a cleanup.
  useLayoutEffect(() => held.settle());
  useLayoutEffect(() => () => held.release(), [held]);
  return held;
}
