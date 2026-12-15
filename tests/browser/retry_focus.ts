/**
 * The steps of the Try again focus specs, under the recovery focus rule of the
 * viewer protocol: the pressed button leaves, so focus moves to the status
 * that replaces it, and then to the content that replaces the status. The
 * first read of a routed address fails, and the test holds each later read,
 * so the status stays while the test checks its focus.
 */

import { expect, type Locator, type Page, type Route } from "@playwright/test";

/**
 * Fail the first read of `path` with `fail`, and hold each later read. The
 * returned list receives the held reads in the order that they arrive.
 */
export async function failThenHold(
  page: Page,
  path: string,
  fail: (route: Route) => Promise<void>,
): Promise<Route[]> {
  const held: Route[] = [];
  let reads = 0;
  await page.route(`**${path}`, (route) => {
    reads += 1;
    if (reads === 1) return fail(route);
    held.push(route);
  });
  return held;
}

/**
 * Press Try again in `region`, wait until the test holds the read that it
 * starts, and check that `status` takes focus. Then let the held read through
 * with `release`, which passes it on unchanged unless a test answers it.
 */
export async function retry(
  held: readonly Route[],
  region: Locator,
  status: Locator,
  release: (route: Route) => Promise<void> = (route) => route.continue(),
): Promise<void> {
  await region.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => held.length).toBe(1);
  await expect(status).toBeFocused();
  await release(held[0]!);
}
