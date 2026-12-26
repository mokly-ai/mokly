/**
 * The host tabs of an embedded viewer's right panel, under the host tab rules
 * of the viewer API: the host's content fills the panel, which ends with short
 * content, and scrolls its own parts, content taller than the panel scrolls the tab's slot, every tab
 * shares the panel's one width and its separator, and in the compact layout the
 * dock names the current host tab and opens the sheet on it at its height.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";
import type { HarnessHostTab } from "../../packages/viewer/tests/browser_host_tab.js";

import { test } from "./browser_test.js";
import { panelRests } from "./panel_actions.js";
import { awaitViewerWork } from "./viewer_work.js";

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
  await panelRests(root);
  // The composer stands at the foot of the panel's body, the log scrolls
  // itself, and the panel's body has nothing to scroll.
  expect(await bottom(composer)).toBeCloseTo(await bottom(body), 0);
  expect(await overflows(root.locator("[data-host-log]"))).toBe(true);
  expect(await overflows(body)).toBe(false);
});

test("the panel ends with a host tab's short content, and its log does not scroll", async ({
  page,
}) => {
  await start(page, 1440, [agent({ content: "short" })]);
  const root = page.locator("#one");
  await root.getByRole("tab", { name: "Agent", exact: true }).click();
  await panelRests(root);
  const panel = root.getByRole("region", { name: "Panel", exact: true });
  const end = await bottom(panel);
  expect(await bottom(root.locator("[data-host-composer]"))).toBeCloseTo(
    end,
    0,
  );
  expect(end).toBeLessThan((await bottom(root)) / 2);
  expect(await overflows(root.locator("[data-host-log]"))).toBe(false);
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
  await panelRests(root);
  expect(await bottom(slot)).toBeCloseTo(await bottom(body), 0);
  expect(await overflows(slot)).toBe(true);
  expect(await overflows(body)).toBe(false);
});

/**
 * The right panel's starting width at each page width, 28px less below the
 * 1180px panel step, which every tab shares.
 */
const PANEL_WIDTHS = [
  { pageWidth: 1280, width: 312 },
  { pageWidth: 1100, width: 284 },
] as const;

for (const { pageWidth, width } of PANEL_WIDTHS)
  test(`at ${pageWidth}px the right panel is ${width}px on Inspect and on each host tab, and the canvas's stage ends 8px before it`, async ({
    page,
  }) => {
    await start(page, pageWidth, [agent(), review()]);
    const root = page.locator("#one");
    const tab = (name: string) => root.getByRole("tab", { name, exact: true });
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width });
    for (const name of ["Agent", "Review", "Inspect"]) {
      await tab(name).click();
      await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width });
    }
  });

test("the separator resizes the panel on a host tab, and every tab keeps that width", async ({
  page,
}) => {
  await start(page, 1100, [agent(), review()]);
  const root = page.locator("#one");
  const tab = (name: string) => root.getByRole("tab", { name, exact: true });
  const separator = root.getByRole("separator", { name: "Resize panel" });
  await tab("Agent").click();
  await separator.press("ArrowLeft");
  await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 300 });

  for (const name of ["Review", "Inspect", "Agent"]) {
    await tab(name).click();
    await expect.poll(() => panelPlace(root)).toEqual({ gap: 8, width: 300 });
    await expect(separator).toHaveAttribute("aria-valuenow", "300");
  }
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

test("in the compact layout the dock names each current host tab and opens the sheet on it at the tab's height, and the sheet spans the viewer", async ({
  page,
}) => {
  await start(page, 390, [
    agent({ sheetHeight: "expanded" }),
    review({ sheetHeight: "compact" }),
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

/**
 * Whether every tab of the right panel's strip fits it: the strip scrolls
 * nothing and fades no edge, and each tab stands inside it.
 */
function stripFits(root: Locator) {
  return root.locator(".mbk-panel-tabs").evaluate((strip) => {
    const box = strip.getBoundingClientRect();
    const tabs = [...strip.querySelectorAll(".mbk-panel-tab")];
    return {
      tabs: tabs.length,
      scrolls: strip.scrollWidth > strip.clientWidth,
      fades:
        strip.hasAttribute("data-fade-start") ||
        strip.hasAttribute("data-fade-end"),
      outside: tabs.filter((tab) => {
        const place = tab.getBoundingClientRect();
        return place.left < box.left - 0.5 || place.right > box.right + 0.5;
      }).length,
    };
  });
}

for (const width of [1280, 1100, 390, 360, 320])
  test(`at ${width}px the five tabs of a strip with three host tabs fit the right panel with no scroll and no fade`, async ({
    page,
  }) => {
    await start(page, width, [
      { id: "comments", label: "Comments", content: "fill" },
      agent(),
      review({ label: "Changes" }),
    ]);
    const root = page.locator("#one");
    if (width < 900)
      await root
        .getByRole("group", { name: "Canvas controls" })
        .getByRole("button", { name: "Browse", exact: true })
        .click();
    await expect
      .poll(() => stripFits(root))
      .toEqual({ tabs: 5, scrolls: false, fades: false, outside: 0 });
  });

test("a pointer over a tab of a four-tab strip shows its key tooltip and moves no tab", async ({
  page,
}) => {
  await start(page, 1280, [
    { id: "comments", label: "Comments", content: "fill" },
    agent(),
  ]);
  const strip = page.locator("#one .mbk-panel-tabs");
  const places = () =>
    strip.getByRole("tab").evaluateAll((tabs) =>
      tabs.map((tab) => {
        const { left, width } = tab.getBoundingClientRect();
        return { left, width };
      }),
    );
  await expect(strip.getByRole("tab")).toHaveCount(4);
  await awaitViewerWork(page, () =>
    window.holdViewerWork(document.fonts.ready.then(() => undefined)),
  );
  const resting = await places();
  await strip.getByRole("tab", { name: "Inspect", exact: true }).hover();
  await expect(strip.locator(".mbk-key-tip")).toBeVisible();
  expect(await places()).toEqual(resting);
});
