/**
 * The right panel's tab strip when its tabs pass its width, under the
 * inspector design's right panel rules: the strip scrolls sideways with no
 * scroll bar, an edge past which tabs stand fades out over 24px, also while
 * the reader scrolls the strip, and the strip scrolls the least distance
 * that shows the selected tab whole, clear of the fade, when the selected
 * tab changes and when the panel opens or changes its width.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import { test } from "./browser_test.js";
import {
  FADE,
  nameTab,
  paintedFades,
  shownWhole,
  stripPlace,
  wheelStrip,
} from "./viewer_panel_strip_helpers.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

const AGENT: HarnessHostTab = { id: "agent", label: "Agent", content: "fill" };
const COMMENTS: HarnessHostTab = {
  id: "comments",
  label: "Comments",
  content: "fill",
};
const REVIEW: HarnessHostTab = {
  id: "review",
  label: "Review",
  content: "fill",
};
const ACCESSIBILITY: HarnessHostTab = {
  id: "accessibility",
  label: "Accessibility",
  content: "fill",
};

/** Start the harness's viewer at a page width with the host's tabs. */
async function start(
  page: Page,
  width: number,
  hostTabs: readonly HarnessHostTab[],
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    (tabs) =>
      window.viewerHarness.start("one", { hostTabs: tabs, responsive: true }),
    hostTabs,
  );
}

test("on a phone the sheet's strip scrolls sideways with no scroll bar, fades only the edges past which tabs stand, also as a sideways wheel scrolls it, and shows the selected tab whole when the host names it and when the sheet opens on it after the reader scrolled it away", async ({
  page,
}) => {
  // Five tabs fit a phone's sheet, so six make its strip scroll.
  await start(page, 390, [COMMENTS, AGENT, REVIEW, ACCESSIBILITY]);
  const root = page.locator("#one");
  const strip = root.getByRole("tablist", { name: "Panel" });
  const dock = root.getByRole("group", { name: "Canvas controls" });
  await dock.getByRole("button", { name: "Browse", exact: true }).click();
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      start: 0,
      before: false,
      after: true,
      fade: { left: 0, right: FADE },
      bar: 0,
    });
  // At the strip's start, only the right edge paints a fade.
  await expect
    .poll(() => paintedFades(page, root))
    .toEqual({ left: false, right: true });
  await nameTab(page, "accessibility");
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
    });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  // At the strip's end, only the left edge paints a fade.
  await expect
    .poll(() => paintedFades(page, root))
    .toEqual({ left: true, right: false });
  // The reader scrolls the selected tab out of view, so only the open's
  // own scroll can show it whole again.
  await wheelStrip(page, root, -1);
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(false);
  await root.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect(strip).toBeHidden();
  await dock
    .getByRole("button", { name: "Accessibility", exact: true })
    .click();
  // A strip with no box reads as showing every tab whole, so the check
  // needs the strip's box and the scroll that the open gives it.
  await expect(strip).toBeVisible();
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
    });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  await nameTab(page, "browse");
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      start: 0,
      before: false,
      after: true,
      fade: { left: 0, right: FADE },
    });
  // The reader's own scroll moves the fades, with no change of tab.
  await wheelStrip(page, root, 0.5);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      before: true,
      after: true,
      fade: { left: FADE, right: FADE },
    });
  await wheelStrip(page, root, 1);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
    });
});

test("when the right panel narrows, the strip scrolls to show the selected tab whole", async ({
  page,
}) => {
  await start(page, 1280, [AGENT, REVIEW, ACCESSIBILITY]);
  const root = page.locator("#one");
  const separator = root.getByRole("separator", { name: "Resize panel" });
  await separator.press("End");
  await nameTab(page, "accessibility");
  // The widest panel holds every tab, so the strip does not scroll.
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: false,
      after: false,
      fade: { left: 0, right: 0 },
    });
  await separator.press("Home");
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({
      before: true,
      after: false,
      fade: { left: FADE, right: 0 },
      bar: 0,
    });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
});

test("a strip whose tabs fit draws no fade and does not scroll", async ({
  page,
}) => {
  await start(page, 1440, [AGENT]);
  const root = page.locator("#one");
  await nameTab(page, "agent");
  await expect
    .poll(() => stripPlace(root, "Agent"))
    .toMatchObject({
      before: false,
      after: false,
      fade: { left: 0, right: 0 },
      bar: 0,
    });
});
