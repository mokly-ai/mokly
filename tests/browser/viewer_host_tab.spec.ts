/**
 * The host tab of an embedded viewer's right panel, under the host tab rules
 * of the viewer API: the host's content fills the panel and scrolls its own
 * parts, content taller than the panel scrolls the tab's slot, the panel
 * takes the tab's width while the tab is current, and in the compact layout
 * the dock names the host tab and opens the sheet on it.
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

/**
 * Start the harness's viewer with the host tab content of `kind`, and with
 * `hostTabWidth` as the host tab's width.
 */
async function start(
  page: Page,
  width: number,
  kind: "fill" | "tall",
  hostTabWidth?: number,
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    (options) =>
      window.viewerHarness.start("one", { ...options, responsive: true }),
    { hostTab: kind, hostTabWidth },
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

/**
 * The right panel's width, and the gap from the end of the canvas's stage,
 * where Fit places the frames, to the panel, in whole pixels.
 */
async function panelPlace(root: Locator) {
  const panel = await root.getByRole("region", { name: "Panel" }).boundingBox();
  if (!panel) throw new Error("The right panel has no box");
  const stageEnd = await root
    .locator(".mbk-canvas-stage")
    .evaluate((element) => element.getBoundingClientRect().right);
  return {
    gap: Math.round(panel.x - stageEnd),
    width: Math.round(panel.width),
  };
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

/**
 * The right panel's widths at each page width: the host tab's 440px and
 * 500px, each 28px less below the 1180px panel step, and Inspect's own.
 */
const PANEL_WIDTHS = [
  { pageWidth: 1280, host: 440, wider: 500, inspect: 312 },
  { pageWidth: 1100, host: 412, wider: 472, inspect: 284 },
] as const;

/**
 * Give the harness's host tab another width. The reader cannot change the
 * app's width, so the host renders the viewer again with the new option.
 */
async function setHostTabWidth(page: Page, width: number) {
  await page.evaluate((next) => {
    const host = window.viewerHarness.get("one");
    const hostTab = host.props.slots?.hostTab;
    if (!hostTab) throw new Error("The harness's viewer has no host tab");
    host.props.slots = {
      ...host.props.slots,
      hostTab: { ...hostTab, width: next },
    };
    host.render();
  }, width);
}

for (const { pageWidth, host, wider, inspect } of PANEL_WIDTHS)
  test(`at ${pageWidth}px the right panel is ${host}px, then ${wider}px, on the host tab and ${inspect}px on Inspect, and the canvas's stage ends 8px before it`, async ({
    page,
  }) => {
    await start(page, pageWidth, "fill", 440);
    const root = page.locator("#one");
    const tab = (name: string) => root.getByRole("tab", { name, exact: true });
    await expect
      .poll(() => panelPlace(root))
      .toEqual({ gap: 8, width: inspect });
    await tab("Agent").click();
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: host });
    await setHostTabWidth(page, 500);
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: wider });
    await tab("Inspect").click();
    await expect
      .poll(() => panelPlace(root))
      .toEqual({ gap: 8, width: inspect });
  });

test("in the compact layout the dock names the host tab and opens the sheet on it, which spans the viewer whatever the tab's width", async ({
  page,
}) => {
  await start(page, 390, "fill", 320);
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
  const spans = () =>
    root.evaluate((element) => {
      const sheet = element.querySelector('[data-floating-panel="right"]');
      return (
        Math.round(sheet?.getBoundingClientRect().width ?? 0) ===
        Math.round(element.getBoundingClientRect().width)
      );
    });
  await expect.poll(spans).toBe(true);
});
