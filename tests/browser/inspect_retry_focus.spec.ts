/**
 * Focus after Try again in Inspect, under the recovery focus rule of the
 * viewer protocol and the hold of the canvas selection contract: a frame
 * whose page Inspect keeps from input takes no focus, so the recovery moves
 * focus to the frame once its page takes input. After the routed stage's
 * Try again, that frame is the stage's first frame, also when a later frame
 * takes input first.
 */

import { expect, type Route } from "@playwright/test";

import { test } from "./browser_test.js";
import { openPanelTab } from "./panel_actions.js";
import { networkFailure } from "./shell_error_allowances.js";
import { canvasFrame } from "./workspace_actions.js";

/** The folder of Welcome's documents. */
const WELCOME = "/static/mokly-generated/example/screens/welcome";

/** Welcome's Mobile document, whose first load fails. */
const MOBILE_DOCUMENT = `${WELCOME}/index.mobile.html`;

/** Welcome's Desktop document, which the stage's first frame shows. */
const DESKTOP_DOCUMENT = `${WELCOME}/index.desktop.html`;

/** Welcome's entry detail, which the routed stage's frames load beside. */
const DETAIL = "/mokly-viewer/entries/example/screens/welcome.json";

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
  let failing = false;
  await page.route(
    (url) => url.pathname === MOBILE_DOCUMENT,
    (route) => {
      if (!failing) return route.continue();
      failing = false;
      return route.abort();
    },
  );
  await page.goto("/view/example/screens/welcome/");
  const frame = page.locator(canvasFrame("mobile"));
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  // Inspect loads the static document, which a live frame of Browse does not
  // show, in a new element. That load fails.
  failing = true;
  await openPanelTab(page, "Inspect");
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "error");
  await page.getByRole("button", { name: "Try again", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(frame).toBeFocused();
});

test("in Inspect Try again of the stage moves focus to its first frame once that frame's page takes input", async ({
  page,
  allowBrowserError,
  baseURL,
}) => {
  // The aborted first read of the detail is the failure under test.
  allowBrowserError(networkFailure(baseURL!, DETAIL));
  const details: Route[] = [];
  let reads = 0;
  await page.route(`**${DETAIL}`, (route) => {
    reads += 1;
    if (reads === 1) return route.abort();
    details.push(route);
  });
  // The first frame's document waits, so a later frame takes input first.
  const desktop: Route[] = [];
  await page.route(
    (url) => url.pathname === DESKTOP_DOCUMENT,
    (route) => {
      desktop.push(route);
    },
  );
  // The stage fails in Inspect, which shows static documents: the test opens
  // Inspect on another screen, and then opens Welcome from the catalogue.
  await page.goto("/view/example/screens/details/");
  await openPanelTab(page, "Inspect");
  await page
    .locator('a[data-nav-row][data-route="example/screens/welcome/index.html"]')
    .click();
  const stage = page
    .getByRole("alert")
    .filter({ hasText: "This screen could not be shown" });
  await expect(stage).toBeVisible();
  await stage.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => details.length).toBe(1);
  // The section shows while the detail loads, and its frames load beside
  // it, as they did at the first load, before the detail failed.
  await expect.poll(() => desktop.length).toBe(2);
  // A press or Tab would move focus, so the test reads the later frame's
  // hold from `inert`, which keeps focus out of a held frame. Its page is
  // ready, but Inspect holds it until its usage arrives with the detail.
  const later = page.locator(canvasFrame("mobile"));
  await expect(later).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(later).toHaveAttribute("inert");
  await details[0]!.continue();
  await expect(later).not.toHaveAttribute("inert");
  await expect(page.locator("body")).toBeFocused();
  await desktop[1]!.continue();
  await expect(page.locator(canvasFrame("desktop"))).toBeFocused();
});
