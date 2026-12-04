/**
 * The host tab of an embedded viewer's right panel, under the host tab rules
 * of the viewer API: the host's content fills the panel and scrolls its own
 * parts, content taller than the panel scrolls the tab's slot, in the
 * compact layout the dock names the host tab and opens the sheet on it, and
 * a long label leaves Fit and the sheet's close control in reach. A host's
 * `showPanel` opens the sheet, the host hears whether the panel shows, and
 * the selection pill opens Inspect.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";
import { LONG_LABEL } from "../../packages/viewer/tests/browser_host_tab_label.js";

import { test } from "./browser_test.js";
import { canvasFrame } from "./workspace_actions.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

/** Start the harness's viewer with the host tab content of `kind`. */
async function start(page: Page, width: number, kind: HarnessHostTab) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    (hostTab) =>
      window.viewerHarness.start("one", { hostTab, responsive: true }),
    kind,
  );
}

/** The bottom edge of an element, in page pixels. */
async function bottom(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element has no box");
  return box.y + box.height;
}

/** The left edge of an element, in page pixels. */
async function left(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element has no box");
  return box.x;
}

/** The right edge of an element, in page pixels. */
async function right(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element has no box");
  return box.x + box.width;
}

/** Whether an element's content overflows its height, so that it scrolls. */
function overflows(locator: Locator): Promise<boolean> {
  return locator.evaluate(
    (element) => element.scrollHeight > element.clientHeight,
  );
}

/** The scrolling body of the right panel. */
function panelBody(root: Locator): Locator {
  return root.locator('[data-floating-panel="right"] [data-floating-scroll]');
}

test("the host's content fills the right panel and scrolls its own log", async ({
  page,
}) => {
  await start(page, 1440, "fill");
  const root = page.locator("#one");
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  const body = panelBody(root);
  const composer = root.locator("[data-host-composer]");
  await expect(composer).toBeVisible();
  // The composer stands at the foot of the panel's body, the log scrolls
  // itself, and the panel's body has nothing to scroll.
  await expect
    .poll(async () => (await bottom(body)) - (await bottom(composer)))
    .toBeCloseTo(0, 0);
  await expect
    .poll(() => overflows(root.locator("[data-host-log]")))
    .toBe(true);
  await expect.poll(() => overflows(body)).toBe(false);
});

test("content taller than the panel scrolls the host tab's slot", async ({
  page,
}) => {
  await start(page, 1440, "tall");
  const root = page.locator("#one");
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  const body = panelBody(root);
  const slot = root.locator('[data-mokly-slot="hostTab"]');
  const end = root.locator("[data-host-end]");
  await expect(slot).toBeVisible();
  await expect
    .poll(async () => (await bottom(body)) - (await bottom(slot)))
    .toBeCloseTo(0, 0);
  await expect(end).not.toBeInViewport();
  // The reader's wheel over the content reaches its end, and the panel's
  // body stays in place.
  await slot.hover();
  await page.mouse.wheel(0, 3000);
  await expect(end).toBeInViewport();
  await expect
    .poll(() => body.evaluate((element) => element.scrollTop))
    .toBe(0);
});

test("in the compact layout the dock names the host tab and opens the sheet on it", async ({
  page,
}) => {
  await start(page, 390, "fill");
  const root = page.locator("#one");
  const dock = root.getByRole("group", { name: "Canvas controls" });
  await dock.getByRole("button", { name: "Inspect", exact: true }).click();
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  await root.getByRole("button", { name: "Close panel", exact: true }).click();
  const agent = dock.getByRole("button", { name: "Agent", exact: true });
  await expect(agent.locator("[data-agent-glyph]")).toHaveCount(1);
  await agent.click();
  await expect(
    root.getByRole("tab", { name: "Agent", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(root.locator("[data-host-composer]")).toBeVisible();
});

test("a long host label ends in an ellipsis, so Fit and the sheet's close control stay in reach", async ({
  page,
}) => {
  await start(page, 320, "long");
  const root = page.locator("#one");
  const dock = root.getByRole("group", { name: "Canvas controls" });
  await dock.getByRole("button", { name: "Inspect", exact: true }).click();
  const host = root.getByRole("tab", { name: LONG_LABEL, exact: true });
  await host.click();
  const close = root.getByRole("button", { name: "Close panel", exact: true });
  // The host's tab ends before the sheet's close control.
  await expect
    .poll(async () => (await left(close)) - (await right(host)))
    .toBeGreaterThanOrEqual(0);
  await close.click();
  await expect(
    dock.getByRole("button", { name: LONG_LABEL, exact: true }),
  ).toBeVisible();
  await expect(
    dock.getByRole("button", { name: "Fit", exact: true }),
  ).toBeInViewport({ ratio: 1 });
});

/** The values of the harness's events of one name, in order. */
function events(page: Page, name: string): Promise<unknown[]> {
  return page.evaluate(
    (name) =>
      window.viewerHarness
        .get("one")
        .events.filter((event) => event.name === name)
        .map((event) => event.value),
    name,
  );
}

test("in the compact layout, showPanel opens the sheet on the host tab, and the selection pill opens Inspect", async ({
  page,
}) => {
  await start(page, 390, "fill");
  const root = page.locator("#one");
  const agent = root.getByRole("tab", { name: "Agent", exact: true });
  await expect(
    root.getByRole("group", { name: "Canvas controls" }),
  ).toBeVisible();
  await page.evaluate(() =>
    window.viewerHarness.get("one").ref.current.showPanel("host"),
  );
  await expect(agent).toHaveAttribute("aria-selected", "true");
  await expect(root.locator("[data-host-composer]")).toBeVisible();
  await expect.poll(() => events(page, "panel-shown")).toEqual([true]);
  await root.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect.poll(() => events(page, "panel-shown")).toEqual([true, false]);
  // A click on a frame selects while the host tab is current, and the pill
  // that names the selection opens Inspect, which shows it.
  await page
    .frameLocator(`#one ${canvasFrame("mobile")}`)
    .getByRole("button", { name: "Visible", exact: true })
    .click();
  const pill = root.locator("[data-selection-pill]");
  await expect(pill).toBeVisible();
  await pill.click();
  await expect(
    root.getByRole("tab", { name: "Inspect", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    root.locator('[data-inspect-section="selection"]'),
  ).toBeVisible();
  await expect
    .poll(() => events(page, "panel-tab"))
    .toEqual(["host", "inspect"]);
});
