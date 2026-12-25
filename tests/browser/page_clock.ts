/**
 * The page's clock and the held reads of the tests that hold a new page. A
 * canvas frame is late when its page is not ready one second after its load
 * starts, so a test that holds a read controls the page's clock: a paused
 * clock moves only when the test moves it, and a running clock pauses only
 * around a hold, so no frame becomes late while the test reads it.
 */

import type { Page, Route } from "@playwright/test";

/** Hold each read of `pattern` until the test lets it through. */
export async function hold(
  page: Page,
  pattern: string | RegExp,
): Promise<Route[]> {
  const held: Route[] = [];
  await page.route(pattern, (route) => {
    held.push(route);
  });
  return held;
}

/** Install the page's clock, paused, so only the test moves its timers. */
export async function pauseClock(page: Page): Promise<void> {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
}

/**
 * Install the page's clock and let it run at the page's pace, so that
 * `pausedWhile` can stop it around a hold. Call it before the page opens.
 */
export function runClock(page: Page): Promise<void> {
  return page.clock.install();
}

/**
 * Run `run` with the running clock of `runClock` paused, and then let the
 * clock run again. The pause starts a quarter of a second ahead of the
 * page's time, because each frame of the page keeps its own clock and a
 * frame's clock can be a little ahead of the page's. No page timer fires
 * while `run` runs.
 */
export async function pausedWhile<T>(
  page: Page,
  run: () => Promise<T>,
): Promise<T> {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 250);
  try {
    return await run();
  } finally {
    await page.clock.resume();
  }
}
