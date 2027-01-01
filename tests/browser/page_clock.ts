/**
 * The page's clock and the held reads of the tests that hold a new page. A
 * canvas frame is late when its page is not ready one second after its load
 * starts, so a test that holds a read controls the page's time: a paused
 * clock moves only when the test moves it, and a paint test keeps the late
 * timer from starting, so no frame becomes late while the test reads it.
 */

import type { Page, Route } from "@playwright/test";

import { LATE_FRAME_DELAY_MS } from "../../packages/viewer/src/shell/frame_late.js";

import { anyHost } from "./frame_address.js";

/**
 * Hold each read of `pattern` until the test lets it through: one read with
 * its own `continue`, or every read with `letThrough`. Each helper here
 * matches `pattern` as `anyHost` says, so it holds a live frame's document.
 */
export async function hold(
  page: Page,
  pattern: string | RegExp,
): Promise<Route[]> {
  const held: Route[] = [];
  await page.route(anyHost(pattern), (route) => {
    held.push(route);
  });
  return held;
}

/**
 * Let the held reads of `pattern` through, and each later read of it. The
 * page keeps a route, because Chromium can lose a request that starts while
 * the last route goes. A page whose stylesheet request is lost never loads,
 * so its frame stays `loading`.
 * See https://issues.chromium.org/issues/546131822.
 */
export async function letThrough(
  page: Page,
  pattern: string | RegExp,
  held: Route[],
): Promise<void> {
  await page.route(anyHost(pattern), (route) => route.continue());
  for (const route of held.splice(0)) await route.continue();
}

/**
 * Give the first read of `pattern` to `answer`, and let each later one
 * through. The page keeps the route, for the reason that `letThrough` gives,
 * so use this in place of a route with `times: 1`.
 */
export async function answerFirst(
  page: Page,
  pattern: string | RegExp,
  answer: (route: Route) => Promise<void>,
): Promise<void> {
  let answered = false;
  await page.route(anyHost(pattern), (route) => {
    if (answered) return route.continue();
    answered = true;
    return answer(route);
  });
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
