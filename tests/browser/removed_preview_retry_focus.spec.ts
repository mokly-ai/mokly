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

import { encodeUrlPath } from "@mokly/model";

import { removedEntryDetailPath } from "../../packages/viewer/src/catalogue/delivery_paths.js";
import { snapshotDocumentPath } from "../../packages/viewer/src/navigation/routes.js";

import { comparisonPaths, test } from "./comparison_test.js";
import { comparisonIndex, snapshotOf } from "./comparison_ui.js";
import { PREVIOUS } from "./previous_version.js";
import { failThenHold, retry } from "./retry_focus.js";
import { networkFailure, responseFailure } from "./shell_error_allowances.js";

/** Press the stage's Try again, and check that its loading state takes focus. */
async function retryStage(page: Page, held: readonly Route[]): Promise<void> {
  const previous = page.locator(PREVIOUS);
  await expect(
    previous.getByRole("heading", { name: "Previous version unavailable" }),
  ).toBeVisible();
  await retry(
    held,
    previous,
    previous
      .locator('[aria-busy="true"]')
      .filter({ hasText: "Loading previous version…" }),
  );
}

test("Try again on a removed page focuses Loading previous version, then its frame", async ({
  page,
  request,
  baseURL,
  allowBrowserError,
}) => {
  const index = await comparisonIndex(request, baseURL);
  const snapshot = snapshotOf(index, comparisonPaths.removedPage);
  // The previous document resolves against the comparison generation's root.
  const document = `/${index.comparisonUrl}${encodeUrlPath(
    snapshotDocumentPath("before", comparisonPaths.removedPage, "light"),
  )}`;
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
  const detail = `/${removedEntryDetailPath(
    index.comparisonUrl,
    comparisonPaths.removedScreen,
  )}`;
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
