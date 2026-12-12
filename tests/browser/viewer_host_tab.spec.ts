/**
 * The host tabs of an embedded viewer's right panel, under the host tab rules
 * of the viewer API: the host's content fills the panel and scrolls its own
 * parts, content taller than the panel scrolls the tab's slot, the panel
 * takes the width of the current host tab, and in the compact layout the
 * dock names the current host tab and opens the sheet on it at its height.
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

/** The harness's Agent tab, with `fill` content unless `tab` says. */
function agent(tab: Partial<HarnessHostTab> = {}): HarnessHostTab {
  return { id: "agent", label: "Agent", content: "fill", ...tab };
}

/** The harness's Review tab, which the host lists after the Agent tab. */
function review(tab: Partial<HarnessHostTab> = {}): HarnessHostTab {
  return { id: "review", label: "Review", content: "fill", ...tab };
}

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
  await start(page, 1440, [agent()]);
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
  await start(page, 1440, [agent({ content: "tall" })]);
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
 * The right panel's widths at each page width: the Agent tab's 440px and
 * then 500px, the Review tab's 380px, each 28px less below the 1180px panel
 * step, and Inspect's own.
 */
const PANEL_WIDTHS = [
  { pageWidth: 1280, agent: 440, wider: 500, review: 380, inspect: 312 },
  { pageWidth: 1100, agent: 412, wider: 472, review: 352, inspect: 284 },
] as const;

/**
 * Give the harness's Agent tab another width. The reader cannot change the
 * app's width, so the host renders the viewer again with the new option.
 */
async function setAgentWidth(page: Page, width: number) {
  await page.evaluate((next) => {
    const host = window.viewerHarness.get("one");
    const tabs = host.props.slots?.hostTabs;
    if (!tabs) throw new Error("The harness's viewer has no host tabs");
    host.props.slots = {
      ...host.props.slots,
      hostTabs: tabs.map((tab) =>
        tab.id === "agent" ? { ...tab, width: next } : tab,
      ),
    };
    host.render();
  }, width);
}

for (const {
  pageWidth,
  agent: first,
  wider,
  review: second,
  inspect,
} of PANEL_WIDTHS)
  test(`at ${pageWidth}px the right panel is ${first}px, then ${wider}px, on the Agent tab, ${second}px on the Review tab and ${inspect}px on Inspect, and the canvas's stage ends 8px before it`, async ({
    page,
  }) => {
    await start(page, pageWidth, [
      agent({ width: 440 }),
      review({ width: 380 }),
    ]);
    const root = page.locator("#one");
    const tab = (name: string) => root.getByRole("tab", { name, exact: true });
    await expect
      .poll(() => panelPlace(root))
      .toEqual({ gap: 8, width: inspect });
    await tab("Agent").click();
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: first });
    await setAgentWidth(page, 500);
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: wider });
    await tab("Review").click();
    await expect
      .poll(() => panelPlace(root))
      .toEqual({ gap: 8, width: second });
    await tab("Inspect").click();
    await expect
      .poll(() => panelPlace(root))
      .toEqual({ gap: 8, width: inspect });
  });

test("a host tab's width applies while it is selected and the reader's width returns on other tabs", async ({
  page,
}) => {
  await start(page, 1100, [agent({ width: 440 }), review()]);
  const root = page.locator("#one");
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  const separator = root.getByRole("separator", { name: "Resize panel" });
  await separator.press("ArrowLeft");
  await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 300 });

  await tab("Agent").click();
  await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 412 });
  await expect(separator).toHaveCount(0);

  await tab("Review").click();
  await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 300 });
  await expect(separator).toHaveAttribute("aria-valuenow", "300");
  await tab("Inspect").click();
  await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 300 });
});

/**
 * The panel's sheet's place in the viewer: whether it spans the viewer's
 * width, and its height as a share of the area that holds it, in hundredths.
 */
function sheetPlace(root: Locator) {
  return root.evaluate((element) => {
    const sheet = element.querySelector<HTMLElement>(
      '[data-floating-panel="right"]',
    );
    const area = sheet?.offsetParent;
    if (!sheet || !area) return undefined;
    const box = sheet.getBoundingClientRect();
    return {
      spans:
        Math.round(box.width) ===
        Math.round(element.getBoundingClientRect().width),
      height: Math.round((box.height / area.clientHeight) * 100),
    };
  });
}

test("in the compact layout the dock names each current host tab and opens the sheet on it at the tab's height, and the sheet spans the viewer whatever the tab's width", async ({
  page,
}) => {
  await start(page, 390, [
    agent({ width: 320, sheetHeight: "expanded" }),
    review({ width: 380, sheetHeight: "compact" }),
  ]);
  const root = page.locator("#one");
  const dock = root.getByRole("group", { name: "Canvas controls" });
  const close = root.getByRole("button", { name: "Close panel", exact: true });
  await dock.getByRole("button", { name: "Browse", exact: true }).click();
  for (const [label, height] of [
    ["Agent", 88],
    ["Review", 64],
  ] as const) {
    await root.getByRole("tab", { name: label, exact: true }).click();
    await close.click();
    const control = dock.getByRole("button", { name: label, exact: true });
    await expect(
      control.locator(`[data-host-glyph="${label.toLowerCase()}"]`),
    ).toHaveCount(1);
    await control.click();
    await expect(
      root.getByRole("tab", { name: label, exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(root.getByText(`${label} composer`)).toBeVisible();
    await expect.poll(() => sheetPlace(root)).toEqual({ spans: true, height });
  }
});
