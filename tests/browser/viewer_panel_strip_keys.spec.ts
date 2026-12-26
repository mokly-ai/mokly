/**
 * The keys of the right panel's tab strip when the tabs pass its width,
 * under the inspector design's right panel rules: each key starts from the
 * focused tab, also while the host holds another one, and the strip scrolls
 * the least distance that shows the tab that the key focuses.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  FADE,
  hostTab,
  nameTab,
  openSheet,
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

const FOUR = ["Comments", "Agent", "Review", "Accessibility"].map(hostTab);

/** The tabs that the viewer asked the host for, in order. */
function requested(page: Page) {
  return page.evaluate(() =>
    window.viewerHarness
      .get("one")
      .events.filter(({ name }) => name === "panel-tab")
      .map(({ value }) => value),
  );
}

test("while the host holds the tab, each arrow key goes on from the focused tab, and a key shows the tab that it focuses whole", async ({
  page,
}) => {
  const root = await openSheet(page, fixture.host.url, FOUR);
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  await nameTab(page, "browse");
  await tab("Browse").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(tab("Comments")).toBeFocused();
  expect(await requested(page)).toEqual(["inspect", "comments"]);
  // The host shortens a label while it handles the key, before the browser
  // reports the scroll.
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    host.props.onPanelTabChange = () => {
      host.props.slots = {
        ...host.props.slots,
        hostTabs: host.props.slots!.hostTabs!.map((item) =>
          item.id === "agent" ? { ...item, label: "Chat" } : item,
        ),
      };
      host.render();
    };
    host.render();
  });
  await page.keyboard.press("End");
  await expect(tab("Accessibility")).toBeFocused();
  await expect(tab("Chat")).toBeAttached();
  await expect(tab("Browse")).toHaveAttribute("aria-selected", "true");
  await expect.poll(() => shownWhole(root, "Accessibility")).toBe(true);
  // A tab that the host adds at once, in front, moves no focus.
  await page.evaluate((history) => {
    const { flush, get, hostTab: make } = window.viewerHarness;
    const host = get("one");
    host.props.onPanelTabChange = () => {
      host.props.slots = {
        ...host.props.slots,
        hostTabs: [make(history), ...host.props.slots!.hostTabs!],
      };
      flush(() => host.render());
    };
    host.render();
  }, hostTab("History"));
  await page.keyboard.press("ArrowLeft");
  await expect(tab("History")).toBeAttached();
  await expect(tab("Review")).toBeFocused();
});

test("an arrow key to a wholly hidden tab scrolls the strip the least distance that shows it clear of the fade", async ({
  page,
}) => {
  const root = await openSheet(
    page,
    fixture.host.url,
    [...FOUR, hostTab("History"), hostTab("Activity")],
    { width: 320 },
  );
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  await tab("Accessibility").click();
  await wheelStrip(page, root, -1);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({ start: 0 });
  // The next tab stands past the strip's end, with no part in view.
  await expect(tab("History")).not.toBeInViewport();
  await page.keyboard.press("ArrowRight");
  await expect(tab("History")).toBeFocused();
  await expect
    .poll(() => stripPlace(root, "History"))
    .toMatchObject({ end: FADE });
});

test("a host that takes each choice late hears that the reader came back to the tab that it holds, and ends on that tab", async ({
  page,
}) => {
  const root = await openSheet(page, fixture.host.url, FOUR);
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  await nameTab(page, "browse");
  await tab("Browse").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(tab("Browse")).toBeFocused();
  // The host takes the choices that it heard, in their order.
  for (const choice of await requested(page)) await nameTab(page, `${choice}`);
  await expect(tab("Browse")).toHaveAttribute("aria-selected", "true");
  expect(await requested(page)).toEqual(["inspect", "browse"]);
});
