/**
 * Focus after Try again of a frame in Inspect, under the recovery focus rule
 * of the viewer protocol and the hold of the canvas selection contract: a
 * frame whose page Inspect keeps from input takes no focus, so the recovery
 * moves focus to the frame once its page takes input.
 */

import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { openPanelTab } from "./panel_actions.js";
import { networkFailure } from "./shell_error_allowances.js";
import { canvasFrame } from "./workspace_actions.js";

/** Welcome's Mobile document, whose first load fails. */
const MOBILE_DOCUMENT =
  "/static/mokly-generated/example/screens/welcome/index.mobile.html";

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("in Inspect Try again of a failed frame moves focus to the frame once its page takes input", async ({
  page,
  allowBrowserError,
  baseURL,
}) => {
  // The aborted first load is the failure under test.
  allowBrowserError(networkFailure(baseURL!, MOBILE_DOCUMENT));
  let loads = 0;
  await page.route(
    (url) => url.pathname === MOBILE_DOCUMENT,
    (route) => {
      loads += 1;
      return loads === 1 ? route.abort() : route.continue();
    },
  );
  await page.goto("/view/example/screens/welcome/");
  const frame = page.locator(canvasFrame("mobile"));
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "error");
  await openPanelTab(page, "Inspect");
  await page.getByRole("button", { name: "Try again", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(frame).toBeFocused();
});
