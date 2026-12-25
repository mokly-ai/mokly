/**
 * The cases in which the right panel's tab strip keeps its selected tab in
 * view, under the inspector design's right panel rules, when the tabs pass
 * its width: a key that moves to a hidden tab, a host that holds the tab, a
 * change of the tabs or of their widths, a right-to-left page, and a tab
 * wider than the room between the fades. A reader's scroll that hides the
 * selected tab holds.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import { test } from "./browser_test.js";
import {
  FADE,
  labelPlace,
  nameTab,
  setHostTabs,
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

/** A host tab whose id is its label in lower case. */
function hostTab(label: string): HarnessHostTab {
  return { id: label.toLowerCase(), label, content: "fill" };
}

const COMMENTS = hostTab("Comments");
const AGENT = hostTab("Agent");
const REVIEW = hostTab("Review");
const ACCESSIBILITY = hostTab("Accessibility");
const LONG = hostTab("Accessibility review and approval");
const FOUR = [COMMENTS, AGENT, REVIEW, ACCESSIBILITY];

/** Open the phone sheet of the harness's viewer with the host's tabs. */
async function openSheet(
  page: Page,
  hostTabs: readonly HarnessHostTab[],
  { direction = "ltr", width = 390 } = {},
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    ({ dir, tabs }) => {
      document.documentElement.dir = dir;
      window.viewerHarness.start("one", { hostTabs: tabs, responsive: true });
    },
    { dir: direction, tabs: hostTabs },
  );
  const root = page.locator("#one");
  await root
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Browse", exact: true })
    .click();
  await expect(root.getByRole("tab", { name: "Browse" })).toBeVisible();
  return root;
}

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
  const root = await openSheet(page, FOUR);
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
});

test("an arrow key to a wholly hidden tab scrolls the strip the least distance that shows it clear of the fade", async ({
  page,
}) => {
  const root = await openSheet(
    page,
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

test("in a right-to-left page the arrow keys move the way they point, the fade stands at the edge past which tabs stand, and the strip shows a tab that the host names whole", async ({
  page,
}) => {
  const root = await openSheet(page, FOUR, { direction: "rtl" });
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({ fade: { left: FADE, right: 0 } });
  await tab("Browse").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(tab("Inspect")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Browse")).toBeFocused();
  await nameTab(page, "accessibility");
  await expect
    .poll(() => stripPlace(root, "Accessibility"))
    .toMatchObject({ fade: { left: 0, right: FADE } });
  // The browser scrolls whole pixels, so its last offset can cut part of one.
  const { start } = await stripPlace(root, "Accessibility");
  expect(start).toBeGreaterThanOrEqual(-1);
});

test("a tab that joins in front of the selected tab keeps it whole, and a scroll that hides it holds until the next selection", async ({
  page,
}) => {
  const HISTORY = hostTab("History");
  const tabs = [AGENT, REVIEW, ACCESSIBILITY, HISTORY];
  const root = await openSheet(page, tabs);
  await nameTab(page, "review");
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  await setHostTabs(page, [COMMENTS, ...tabs]);
  await expect(root.getByRole("tab", { name: "Comments" })).toBeAttached();
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  await wheelStrip(page, root, -1);
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({ start: 0 });
  expect(await shownWhole(root, "Review")).toBe(false);
  // A shorter list shows the tab at the reader's offset, and the hold stays.
  await setHostTabs(page, tabs);
  await expect(root.getByRole("tab", { name: "Comments" })).toBeHidden();
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  await setHostTabs(page, [hostTab("Activity"), COMMENTS, ...tabs]);
  await expect(root.getByRole("tab", { name: "Activity" })).toBeAttached();
  expect(await stripPlace(root, "Browse")).toMatchObject({ start: 0 });
  await nameTab(page, "agent");
  await expect.poll(() => shownWhole(root, "Agent")).toBe(true);
});

test("a strip that narrows in the render that changes its tabs shows the selected tab whole", async ({
  page,
}) => {
  const root = await openSheet(page, [AGENT, REVIEW]);
  await nameTab(page, "review");
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  // One commit holds both changes. A host's own layout can do this, and no
  // reader's action does.
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    document.getElementById("one")!.style.width = "300px";
    const tabs = host.props.slots!.hostTabs!;
    host.props.slots = {
      ...host.props.slots,
      hostTabs: tabs.map((tab) =>
        tab.id === "review" ? { ...tab, label: "Review 2" } : tab,
      ),
    };
    window.viewerHarness.flush(() => host.render());
  });
  await expect.poll(() => shownWhole(root, "Review 2")).toBe(true);
});

test("the selected tab stays whole when a font changes the tabs' widths in the frame after the strip scrolled to it", async ({
  page,
}) => {
  const root = await openSheet(page, FOUR);
  // The font's arrival has no event that a test can hold, so the letters
  // widen by a style, before the browser reports the strip's own scroll.
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    Object.assign(host.props, { panelTab: "review" });
    window.viewerHarness.flush(() => host.render());
    const style = document.createElement("style");
    style.textContent = ".mbk-panel-tab { letter-spacing: 2px !important; }";
    document.head.append(style);
  });
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
});

/** How far the label of a tab stands from the strip's centre, rightward. */
async function offCentre(root: Locator, label: string): Promise<number> {
  const { start, end } = await labelPlace(root, label);
  return (start - end) / 2;
}

/** Wait until a label stands `distance` from the centre, within a pixel. */
async function expectOffCentre(root: Locator, label: string, distance: number) {
  await expect
    .poll(async () => Math.abs((await offCentre(root, label)) - distance))
    .toBeLessThanOrEqual(1);
}

test("the strip centres the label of a tab wider than the room between the fades, and keeps still while the label shows clear", async ({
  page,
}) => {
  // In a strip of 264px, the long tab is 245px wide and the wide one 217px.
  const root = await openSheet(page, [LONG, REVIEW], { width: 320 });
  await nameTab(page, LONG.id);
  await expectOffCentre(root, LONG.label, 0);
  const wide = hostTab("Accessibility review approval");
  await setHostTabs(page, [wide, REVIEW]);
  await nameTab(page, wide.id);
  await expectOffCentre(root, wide.label, 0);
  // While another tab is selected, the reader scrolls the label to 8px left
  // of the centre, clear of both fades. The next selection leaves it there.
  await nameTab(page, "browse");
  await expect
    .poll(() => stripPlace(root, "Browse"))
    .toMatchObject({ start: 0 });
  await root.getByRole("tab", { name: "Browse" }).hover();
  await page.mouse.wheel((await offCentre(root, wide.label)) + 8, 0);
  await expectOffCentre(root, wide.label, -8);
  const place = await offCentre(root, wide.label);
  await nameTab(page, wide.id);
  await expect(root.getByRole("tab", { name: wide.label })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(await offCentre(root, wide.label)).toBe(place);
});

test("a press on a long last tab whose label shows clear at the strip's end moves nothing", async ({
  page,
}) => {
  const root = await openSheet(page, [REVIEW, LONG], { width: 320 });
  const tab = root.getByRole("tab", { name: LONG.label });
  await wheelStrip(page, root, 1);
  await expect
    .poll(() => stripPlace(root, LONG.label))
    .toMatchObject({ end: 0 });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  expect(await stripPlace(root, LONG.label)).toMatchObject({
    end: 0,
    fade: { left: FADE, right: 0 },
  });
});
