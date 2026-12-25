/**
 * The cases in which the right panel's tab strip keeps its selected tab in
 * view, under the inspector design's right panel rules, when the tabs pass
 * its width: a change of the tabs or of their widths, a right-to-left page,
 * and a tab wider than the room between the fades. A reader's scroll that
 * hides the selected tab holds.
 */

import { expect, type Locator } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  FADE,
  hostTab,
  labelPlace,
  nameTab,
  openSheet,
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

const COMMENTS = hostTab("Comments");
const AGENT = hostTab("Agent");
const REVIEW = hostTab("Review");
const ACCESSIBILITY = hostTab("Accessibility");
const LONG = hostTab("Accessibility review and approval");
const FOUR = [COMMENTS, AGENT, REVIEW, ACCESSIBILITY];

test("in a right-to-left page the arrow keys move the way they point, the fade stands at the edge past which tabs stand, and the strip shows a tab that the host names whole", async ({
  page,
}) => {
  const root = await openSheet(page, fixture.host.url, FOUR, {
    direction: "rtl",
  });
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
  const root = await openSheet(page, fixture.host.url, tabs);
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

test("when tabs leave and the strip's end moves back, a reader's scroll that hid the selected tab still holds", async ({
  page,
}) => {
  const kept = [REVIEW, ACCESSIBILITY, COMMENTS];
  const root = await openSheet(page, fixture.host.url, [
    ...kept,
    AGENT,
    hostTab("History"),
  ]);
  await nameTab(page, "review");
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  await wheelStrip(page, root, 1);
  await expect
    .poll(() => stripPlace(root, "History"))
    .toMatchObject({ after: false });
  expect(await shownWhole(root, "Review")).toBe(false);
  const strip = root.getByRole("tablist", { name: "Panel" });
  await strip.evaluate((element) => {
    element.addEventListener("scroll", () => {
      element.dataset.scrolled = String(element.scrollLeft);
    });
  });
  // The shorter strip ends sooner, so the browser moves it back to Review.
  await setHostTabs(page, kept);
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  // The strip has heard of the move once its event came at the new end.
  await expect
    .poll(() =>
      strip.evaluate(
        (element) => element.dataset.scrolled === String(element.scrollLeft),
      ),
    )
    .toBe(true);
  const { start } = await stripPlace(root, "Browse");
  await setHostTabs(page, [LONG, ...kept]);
  await expect(root.getByRole("tab", { name: LONG.label })).toBeAttached();
  expect(await stripPlace(root, "Browse")).toMatchObject({ start });
  expect(await shownWhole(root, "Review")).toBe(false);
});

test("a scroll that shows the selected tab again counts when the host adds a tab before the scroll's event", async ({
  page,
}) => {
  const tabs = [REVIEW, ACCESSIBILITY, COMMENTS, AGENT, hostTab("History")];
  const root = await openSheet(page, fixture.host.url, tabs);
  await nameTab(page, "review");
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  const strip = root.getByRole("tablist", { name: "Panel" });
  const shown = await strip.evaluate((element) => element.scrollLeft);
  await wheelStrip(page, root, 1);
  await expect
    .poll(() => stripPlace(root, "History"))
    .toMatchObject({ after: false });
  expect(await shownWhole(root, "Review")).toBe(false);
  // One task holds the scroll and the host's edit, so the event comes last.
  await strip.evaluate((element, offset) => {
    const host = window.viewerHarness.get("one");
    element.scrollLeft = offset;
    host.props.slots = {
      ...host.props.slots,
      hostTabs: [
        ...host.props.slots!.hostTabs!,
        window.viewerHarness.hostTab({
          id: "approvals",
          label: "Approvals",
          content: "fill",
        }),
      ],
    };
    window.viewerHarness.flush(() => host.render());
  }, shown);
  await expect(root.getByRole("tab", { name: "Approvals" })).toBeAttached();
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
  await setHostTabs(page, [LONG, ...tabs]);
  await expect(root.getByRole("tab", { name: LONG.label })).toBeAttached();
  await expect.poll(() => shownWhole(root, "Review")).toBe(true);
});

test("a strip that changes its width in the render that changes its tabs shows the selected tab whole, also after the reader scrolled it away", async ({
  page,
}) => {
  const root = await openSheet(page, fixture.host.url, FOUR);
  await nameTab(page, "accessibility");
  let label = "Accessibility";
  // The second width stays within the same whole pixel.
  for (const [width, next] of [
    ["300px", "Accessible"],
    ["299.6px", "Access"],
  ] as const) {
    await expect.poll(() => shownWhole(root, label)).toBe(true);
    await wheelStrip(page, root, -1);
    await expect
      .poll(() => stripPlace(root, "Browse"))
      .toMatchObject({ start: 0 });
    expect(await shownWhole(root, label)).toBe(false);
    // One commit holds both changes. A host's own layout can do this, and no
    // reader's action does.
    await page.evaluate(
      ({ name, size }) => {
        const host = window.viewerHarness.get("one");
        document.getElementById("one")!.style.width = size;
        host.props.slots = {
          ...host.props.slots,
          hostTabs: host.props.slots!.hostTabs!.map((tab) =>
            tab.id === "accessibility" ? { ...tab, label: name } : tab,
          ),
        };
        window.viewerHarness.flush(() => host.render());
      },
      { name: next, size: width },
    );
    label = next;
  }
  await expect.poll(() => shownWhole(root, label)).toBe(true);
});

test("the selected tab stays whole when a font changes the tabs' widths in the frame after the strip scrolled to it", async ({
  page,
}) => {
  const root = await openSheet(page, fixture.host.url, FOUR);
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
  const root = await openSheet(page, fixture.host.url, [LONG, REVIEW], {
    width: 320,
  });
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
  const root = await openSheet(page, fixture.host.url, [REVIEW, LONG], {
    width: 320,
  });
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
