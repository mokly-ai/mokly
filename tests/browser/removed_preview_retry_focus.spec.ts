/**
 * Focus after Try again on a removed entry's previous version, under the
 * recovery focus rule of the viewer protocol: the pressed button leaves, so
 * focus moves to `Loading previous version…`, and then to the first frame of
 * the section. The first read fails, and the retried read waits until the
 * test lets it through. A removed screen reads its frames from its
 * historical file, so when that file fails, its stage and Inspect's head
 * both offer Try again.
 */

import { expect, type Page, type Route } from "@playwright/test";

import { comparisonPaths, test } from "./comparison_test.js";
import { comparisonIndex, snapshotOf } from "./comparison_ui.js";
import { PREVIOUS } from "./previous_version.js";
import { networkFailure, responseFailure } from "./shell_error_allowances.js";

/** Fail the first read of `path` with `fail`, and hold each later read. */
async function failThenHold(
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

/** Press the stage's Try again, and check that its loading state takes focus. */
async function retryStage(page: Page, held: Route[]): Promise<void> {
  const previous = page.locator(PREVIOUS);
  await expect(
    previous.getByRole("heading", { name: "Previous version unavailable" }),
  ).toBeVisible();
  await previous
    .getByRole("button", { name: "Try again", exact: true })
    .click();
  await expect.poll(() => held.length).toBe(1);
  await expect(
    previous
      .locator('[aria-busy="true"]')
      .filter({ hasText: "Loading previous version…" }),
  ).toBeFocused();
  await held[0]!.continue();
}

test("Try again on a removed page focuses Loading previous version, then its frame", async ({
  page,
  request,
  baseURL,
  allowBrowserError,
}) => {
  const index = await comparisonIndex(request, baseURL);
  const snapshot = snapshotOf(index, comparisonPaths.removedPage);
  const document = `/${index.comparisonUrl}snapshots/before/mokly-generated/${comparisonPaths.removedPage}/index.html`;
  // The first read of the previous document is the failure under test.
  allowBrowserError(responseFailure(baseURL!, document, 503));
  const held = await failThenHold(page, document, (route) =>
    route.fulfill({ status: 503, body: "" }),
  );
  await page.goto(`/view/${comparisonPaths.removedPage}/?snapshot=${snapshot}`);
  await retryStage(page, held);
  await expect(
    page.locator(PREVIOUS).locator("iframe[data-mokly-preview-frame]"),
  ).toBeFocused();
});

test("a removed screen whose historical file failed offers Try again on its stage and in its head, and the stage's focuses its first frame", async ({
  page,
  request,
  baseURL,
  allowBrowserError,
}) => {
  const index = await comparisonIndex(request, baseURL);
  const snapshot = snapshotOf(index, comparisonPaths.removedScreen);
  const detail = `/${index.comparisonUrl}entries/${comparisonPaths.removedScreen}.json`;
  // The aborted first read of the historical file is the failure under test.
  allowBrowserError(networkFailure(baseURL!, detail));
  const held = await failThenHold(page, detail, (route) => route.abort());
  await page.goto(
    `/view/${comparisonPaths.removedScreen}/?snapshot=${snapshot}`,
  );
  const head = page.getByRole("region", { name: "Details" });
  await expect(head.getByRole("alert")).toHaveText(
    "Description couldn’t be loaded.",
  );
  await expect(
    head.getByRole("button", { name: "Try again", exact: true }),
  ).toBeVisible();
  await retryStage(page, held);
  // The order of the frames is the section's: the first one takes focus.
  await expect(page.locator(PREVIOUS).locator("iframe").first()).toBeFocused();
  await expect(head.getByRole("alert")).toHaveCount(0);
});
