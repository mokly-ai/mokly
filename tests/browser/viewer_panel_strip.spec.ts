/**
 * The right panel's tab strip when its tabs pass its width, under the
 * inspector design's right panel rules: the strip scrolls sideways with no
 * scroll bar, an edge past which tabs stand fades out over 24px, and the
 * strip scrolls the least distance that shows the selected tab whole, clear
 * of the fade, when the selected tab changes and when the panel opens or
 * changes its width.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

/** The fade's width at an edge past which tabs stand. */
const FADE = 24;

const AGENT: HarnessHostTab = { id: "agent", label: "Agent", content: "fill" };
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

/**
 * Name the panel's tab as the host. The reader cannot do this, and a host's
 * value moves no focus, so the strip's own scroll alone shows the tab.
 */
async function nameTab(page: Page, panelTab: string) {
  await page.evaluate((next) => {
    const host = window.viewerHarness.get("one");
    Object.assign(host.props, { panelTab: next });
    host.render();
  }, panelTab);
}

/**
 * Where the strip shows the tab `label`: its distance from each edge of the
 * strip, whether tabs stand past the strip's start and end, whether the
 * strip draws a fade, and the height that a scroll bar takes.
 */
function stripPlace(root: Locator, label: string) {
  return root
    .getByRole("tablist", { name: "Panel" })
    .evaluate((strip: HTMLElement, name: string) => {
      const tab = [...strip.querySelectorAll('[role="tab"]')].find(
        (element) => element.textContent === name,
      );
      if (!tab) throw new Error(`No tab ${name}`);
      const box = strip.getBoundingClientRect();
      const shown = tab.getBoundingClientRect();
      return {
        start: Math.round(shown.left - box.left),
        end: Math.round(box.right - shown.right),
        before: strip.scrollLeft > 0,
        after:
          Math.ceil(strip.scrollLeft + strip.clientWidth) < strip.scrollWidth,
        fade: getComputedStyle(strip).maskImage !== "none",
        bar: strip.offsetHeight - strip.clientHeight,
      };
    }, label);
}

/** Whether the strip shows the tab whole, clear of each edge's fade. */
async function shownWhole(root: Locator, label: string): Promise<boolean> {
  const place = await stripPlace(root, label);
  return (
    place.start >= (place.before ? FADE : 0) &&
    place.end >= (place.after ? FADE : 0)
  );
}

test("on a phone the sheet's strip scrolls sideways under a fade with no scroll bar, and shows the selected tab whole when the host names it and when the sheet opens on it", async ({
  page,
}) => {
  await start(page, 390, [AGENT, REVIEW, ACCESSIBILITY]);
  const root = page.locator("#one");
  const dock = root.getByRole("group", { name: "Canvas controls" });
  await dock.getByRole("button", { name: "Browse", exact: true }).click();
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({
      start: 0,
      before: false,
      after: true,
      fade: true,
      bar: 0,
    });
  await nameTab(page, "accessibility");
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({ before: true, after: false, fade: true });
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  await root.getByRole("button", { name: "Close panel", exact: true }).click();
  await dock
    .getByRole("button", { name: "Accessibility", exact: true })
    .click();
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  await nameTab(page, "browse");
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({ start: 0, before: false, after: true });
});

/**
 * Give the harness's host tab `id` another width. The reader cannot change
 * the app's width, so the host renders the viewer again with the new option.
 */
async function setWidth(page: Page, id: string, width: number) {
  await page.evaluate(
    ([tab, next]) => {
      const host = window.viewerHarness.get("one");
      const tabs = host.props.slots?.hostTabs ?? [];
      host.props.slots = {
        ...host.props.slots,
        hostTabs: tabs.map((each) =>
          each.id === tab ? { ...each, width: next } : each,
        ),
      };
      host.render();
    },
    [id, width] as const,
  );
}

test("when the right panel narrows, the strip scrolls to show the selected tab whole", async ({
  page,
}) => {
  await start(page, 1280, [AGENT, REVIEW, { ...ACCESSIBILITY, width: 440 }]);
  const root = page.locator("#one");
  await nameTab(page, "accessibility");
  // The tab's 440px panel holds every tab, so the strip does not scroll.
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({ before: false, after: false, fade: false });
  await setWidth(page, "accessibility", 300);
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({ before: true, after: false, fade: true, bar: 0 });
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
    .toMatchObject({ before: false, after: false, fade: false, bar: 0 });
});
