import { type Locator, type Page, expect, test } from "@playwright/test";

import { SITE_PATHS } from "../../src/navigation.js";

/**
 * The status bar's zoom control and the zoom island, in a real browser: a
 * zoomed page takes the layout of the browser's own zoom, which gives the
 * page a window that is smaller by the zoom; the zoom holds across pages and
 * before the first paint; the control keeps its place; and the steps end
 * where the layout does. The footer spec checks the names of the buttons, and
 * the chrome spec their targets.
 */

/** The control's group. */
function control(page: Page): Locator {
  return page.getByRole("group", { exact: true, name: "Zoom" });
}

/** One of the control's two steps. */
function step(page: Page, name: "Zoom in" | "Zoom out"): Locator {
  return control(page).getByRole("button", { exact: true, name });
}

/** The zoom level, which returns the page to 100%. */
function level(page: Page): Locator {
  return control(page).getByRole("button", { name: /^Zoom to 100%, now / });
}

/** Zoom the page in until the level shows the last of the named steps. */
async function zoomIn(page: Page, steps: readonly number[]): Promise<void> {
  for (const percent of steps) {
    await step(page, "Zoom in").click();
    await expect(level(page)).toHaveText(`${percent}%`);
  }
}

/** The bottom of the control in the window, in whole pixels. */
async function bottom(page: Page): Promise<number> {
  return control(page).evaluate((node) =>
    Math.round(node.getBoundingClientRect().bottom),
  );
}

/**
 * What the page's layout gives: whether each part of the two compositions
 * shows, the hero's type, which follows the window's width, the width of the
 * footer frame, and the width that the page's own size tag names. Lengths
 * are in the page's pixels.
 */
async function layout(page: Page, zoom: number): Promise<unknown> {
  await expect(page.locator("[data-site-measured]").first()).toBeAttached();
  return page.evaluate((zoom) => {
    const shows = (selector: string) =>
      document.querySelector(selector)?.checkVisibility();
    const frame = document.querySelector(".site-footer-inner");
    const size = document.querySelector(
      '[data-site-measure="size"][data-site-measured]',
    );
    return {
      frame: Math.round((frame?.getBoundingClientRect().width ?? 0) / zoom),
      heading: getComputedStyle(document.querySelector("h1")!).fontSize,
      menu: shows(".site-menu-button"),
      nav: shows(".site-nav"),
      size: size?.textContent?.split(" ")[0],
      subBar: shows(".site-docs-subbar"),
    };
  }, zoom);
}

test(
  "a zoomed page takes the layout of the browser's own zoom",
  { tag: "@desktop" },
  async ({ browser, page }) => {
    for (const { percent, steps } of [
      { percent: 150, steps: [110, 125, 150] },
      { percent: 200, steps: [175, 200] },
    ]) {
      const zoom = percent / 100;
      await page.goto(SITE_PATHS.docs);
      await zoomIn(page, steps);
      const native = await browser.newPage({
        deviceScaleFactor: zoom,
        viewport: { height: 900 / zoom, width: 1440 / zoom },
      });
      await native.goto(new URL(SITE_PATHS.docs, page.url()).href);
      const expected = await layout(native, 1);
      await expect
        .poll(() => layout(page, zoom), { message: `${percent}%` })
        .toEqual(expected);
      await native.close();
    }
  },
);

test("the control steps the zoom, keeps its place and returns to 100%", async ({
  page,
}) => {
  await page.goto(SITE_PATHS.terms);
  await control(page).scrollIntoViewIfNeeded();
  const place = await bottom(page);
  await step(page, "Zoom in").click();
  await expect(level(page)).toHaveAccessibleName("Zoom to 100%, now 110%");
  await expect(page.locator("html")).toHaveCSS("zoom", "1.1");
  expect(Math.abs((await bottom(page)) - place)).toBeLessThanOrEqual(1);
  await level(page).click();
  await expect(level(page)).toHaveText("100%");
  await expect(page.locator("html")).toHaveCSS("zoom", "1");
  await step(page, "Zoom out").click();
  await expect(level(page)).toHaveText("90%");
  await expect(page.locator("html")).toHaveCSS("zoom", "0.9");
});

test(
  "a kept zoom holds on the next page from its first frame",
  { tag: "@desktop" },
  async ({ page }) => {
    await page.goto(SITE_PATHS.terms);
    await zoomIn(page, [110, 125, 150, 175, 200]);
    // Record, in each frame that the next page draws, whether its header
    // shows the desktop links, which a 1440px window drops at 200%.
    await page.addInitScript(() => {
      const record = window as Window & { navFrames?: boolean[] };
      const frames: boolean[] = (record.navFrames = []);
      const look = () => {
        const nav = document.querySelector(".site-nav");
        if (nav) frames.push(nav.checkVisibility());
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto(SITE_PATHS.privacy);
    await expect(level(page)).toHaveText("200%");
    const frames = await page.evaluate(
      () => (window as Window & { navFrames?: boolean[] }).navFrames,
    );
    expect(new Set(frames)).toEqual(new Set([false]));
  },
);

test(
  "Zoom in ends at the last step that leaves the page 320px, and keeps focus",
  { tag: "@mobile" },
  async ({ page }) => {
    await page.goto(SITE_PATHS.terms);
    await zoomIn(page, [110]);
    await expect(step(page, "Zoom in")).toBeDisabled();
    await page.keyboard.press("Enter");
    await expect(level(page)).toHaveText("110%");
    await expect(step(page, "Zoom in")).toBeFocused();
    // A window that no longer holds the step shows the step that it holds,
    // and the kept step returns with the room for it.
    await page.setViewportSize({ height: 900, width: 340 });
    await expect(level(page)).toHaveText("100%");
    await page.setViewportSize({ height: 900, width: 390 });
    await expect(level(page)).toHaveText("110%");
  },
);

test.describe("on a phone", { tag: "@mobile" }, () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { height: 390, width: 844 },
  });

  test("a zoom kept in landscape shows the step that fits the next page in portrait", async ({
    page,
  }) => {
    await page.goto(SITE_PATHS.terms);
    await zoomIn(page, [110, 125, 150, 175, 200]);
    await page.setViewportSize({ height: 844, width: 390 });
    await page.goto(SITE_PATHS.privacy);
    await expect(level(page)).toHaveText("110%");
    await expect(page.locator("html")).toHaveCSS("zoom", "1.1");
  });
});

test(
  "a zoomed page prints as it does at 100% and keeps the reader's place",
  { tag: "@desktop" },
  async ({ page }) => {
    /** The number of pages in the page's printout. */
    const printed = async (): Promise<number> => {
      const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
      return pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    };
    await page.goto(SITE_PATHS.terms);
    const pages = await printed();
    expect(pages).toBeGreaterThan(1);
    await zoomIn(page, [110, 125, 150, 175, 200]);
    const place = await page.evaluate(() => window.scrollY);
    expect(await printed()).toBe(pages);
    await expect(level(page)).toHaveText("200%");
    await expect(page.locator("html")).toHaveCSS("zoom", "2");
    expect(await page.evaluate(() => window.scrollY)).toBe(place);
  },
);

test.describe("without script", { tag: "@desktop" }, () => {
  test.use({ javaScriptEnabled: false });

  test("the zoom control does not show", async ({ page }) => {
    await page.goto(SITE_PATHS.terms);
    await expect(page.getByText("4 in this file")).toBeVisible();
    await expect(page.locator(".site-statusbar-zoom")).toBeHidden();
  });
});
