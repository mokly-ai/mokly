/**
 * One request to scroll a scroller, such as to a new selection, that waits
 * until the scroller has a box. A scroller that hides, such as in a closed
 * sheet or a tab that is not selected, has no box, so a scroll then moves
 * nothing. The scroller's owner makes each request here: it is served at once
 * where the scroller has a box, and otherwise when the scroller gets one,
 * before the browser paints it. Each request is served once, and a new one
 * takes the place of a request that still waits, also in the render that
 * shows the scroller, so only the last one scrolls.
 */

import { useLayoutEffect, useState, type RefObject } from "react";

/** Scrolls the scroller, which has a box. */
export type ServeReveal = (scroller: HTMLElement) => void;

/** The one request that a scroller holds. */
export interface HeldReveal {
  /** Drop the request that waits, if any. */
  cancel(): void;
  /**
   * Call `serve` once the scroller has a box: now, or when it gets one. It
   * takes the place of a request that waits. Call it from an effect or an
   * event, when the scroller holds what `serve` scrolls to.
   */
  request(serve: ServeReveal): void;
}

class ScrollerReveal implements HeldReveal {
  private observer: ResizeObserver | undefined;
  /** The element that the observer observes. */
  private observed: HTMLElement | undefined;
  private serve: ServeReveal | undefined;

  constructor(private readonly scroller: RefObject<HTMLElement | null>) {}

  cancel(): void {
    this.serve = undefined;
    this.release();
  }

  request(serve: ServeReveal): void {
    this.serve = serve;
    this.settle();
    this.observe();
  }

  /**
   * Observe the scroller while a request waits, and its new element where
   * another one took its place. The observer reports the scroller's size when
   * it starts and at each change, so it also finds a scroller that shows.
   */
  observe(): void {
    const scroller = this.serve && (this.scroller.current ?? undefined);
    if (scroller === this.observed) return;
    this.release();
    if (!scroller || typeof ResizeObserver === "undefined") return;
    this.observed = scroller;
    this.observer = new ResizeObserver(() => this.settle());
    this.observer.observe(scroller);
  }

  /** Stop the observer, and keep a request that waits. */
  release(): void {
    this.observer?.disconnect();
    this.observer = undefined;
    this.observed = undefined;
  }

  /** Serve the request that waits, where the scroller has a box. */
  private settle(): void {
    const { serve } = this;
    const scroller = this.scroller.current;
    if (!serve || !scroller || scroller.clientHeight <= 0) return;
    this.cancel();
    serve(scroller);
  }
}

/**
 * The one request that `scroller` holds, the same object at each render. The
 * unmount stops its observer. The component that calls the hook gives the same
 * ref at each render, and renders again when the ref's element changes.
 */
export function useHeldReveal(
  scroller: RefObject<HTMLElement | null>,
): HeldReveal {
  const [held] = useState(() => new ScrollerReveal(scroller));
  // Each commit observes for a request that waits, for a scroller that mounts
  // after it, and for effects that React runs again after a cleanup. It
  // serves nothing, so the owner's request of the same commit comes first.
  useLayoutEffect(() => held.observe());
  useLayoutEffect(() => () => held.release(), [held]);
  return held;
}
