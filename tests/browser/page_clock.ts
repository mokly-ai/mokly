/**
 * The page's clock and the held reads of the tests that hold a new page. A
 * canvas frame is late when its page is not ready one second after its load
 * starts, so a test that holds a read controls the page's time: a paused
 * clock moves only when the test moves it, and a paint test keeps the late
 * timer from starting, so no frame becomes late while the test reads it.
 */

import type { Page, Route } from "@playwright/test";

import { LATE_FRAME_DELAY_MS } from "../../packages/viewer/src/shell/frame_late.js";

/** The reads that a test holds, in the order in which the page asked. */
export type HeldReads = Route[] & {
  /** Let each held read and each later read of the pattern through. */
  release(): Promise<void>;
};

/**
 * Hold each read of `pattern` until the test lets it through. The route stays
 * after `release`, because the removal of a page's last route turns off
 * Chromium's request interception, and Chromium then loses a request that it
 * is about to pause: the request never ends, and its page never loads. Do not
 * call `page.unroute` while a page loads.
 */
export async function hold(
  page: Page,
  pattern: string | RegExp,
): Promise<HeldReads> {
  let released = false;
  const held: HeldReads = Object.assign([] as Route[], {
    async release() {
      released = true;
      for (const route of held.splice(0)) await route.continue();
    },
  });
  await page.route(pattern, async (route) => {
    if (released) await route.continue();
    else held.push(route);
  });
  return held;
}

/** Install the page's clock, paused, so only the test moves its timers. */
export async function pauseClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
}

/**
 * Install the page's clock and let it run at the page's pace. Call it before
 * the page opens.
 */
export function runClock(page: Page): Promise<void> {
  return page.clock.install();
}

/**
 * Keep the late frames of the page from starting their timer, so that a
 * frame that waits for a held read never becomes late, at any run speed.
 * A paint test compares the held frame with its picture from before the
 * switch, and the late note and veil would change that picture. The timer
 * is the one call of `setTimeout` with the late delay, so the page's other
 * timers still run on its clock. The late state has its own spec,
 * `canvas_late_frame.spec.ts`.
 */
export function holdLateFrames(page: Page): Promise<void> {
  return page.evaluate((delay) => {
    const start = window.setTimeout;
    window.setTimeout = ((
      run: TimerHandler,
      ms?: number,
      ...args: unknown[]
    ) =>
      ms === delay ? 0 : start(run, ms, ...args)) as typeof window.setTimeout;
  }, LATE_FRAME_DELAY_MS);
}
