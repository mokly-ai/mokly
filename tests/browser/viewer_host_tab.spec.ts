/**
 * The host tab of an embedded viewer's right panel, under the host tab rules
 * of the viewer API: the host's content fills the panel and scrolls its own
 * parts, content taller than the panel scrolls the tab's slot, and in the
 * compact layout the dock names the host tab and opens the sheet on it.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";

import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;

test.beforeAll(async () => {
  fixture = await viewerFixture();
});

test.afterAll(async () => {
  await fixture?.close();
});

/** Start the harness's viewer with the host tab content of `kind`. */
async function start(page: Page, width: number, kind: "fill" | "tall") {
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

/** Whether an element's content overflows its height, so that it scrolls. */
function overflows(locator: Locator): Promise<boolean> {
  return locator.evaluate(
    (element) => element.scrollHeight > element.clientHeight,
  );
}

test("the host's content fills the right panel and scrolls its own log", async ({
  page,
}) => {
  await start(page, 1440, "fill");
  const root = page.locator("#one");
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  const body = root.locator('[data-floating-panel="right"] .mbk-float-body');
  const composer = root.locator("[data-host-composer]");
  await expect(composer).toBeVisible();
  // The composer stands at the foot of the panel's body, the log scrolls
  // itself, and the panel's body has nothing to scroll.
  expect(await bottom(composer)).toBeCloseTo(await bottom(body), 0);
  expect(await overflows(root.locator("[data-host-log]"))).toBe(true);
  expect(await overflows(body)).toBe(false);
});

test("content taller than the panel scrolls the host tab's slot", async ({
  page,
}) => {
  await start(page, 1440, "tall");
  const root = page.locator("#one");
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  const body = root.locator('[data-floating-panel="right"] .mbk-float-body');
  const slot = root.locator('[data-mokly-slot="hostTab"]');
  await expect(slot).toBeVisible();
  expect(await bottom(slot)).toBeCloseTo(await bottom(body), 0);
  expect(await overflows(slot)).toBe(true);
  expect(await overflows(body)).toBe(false);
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
