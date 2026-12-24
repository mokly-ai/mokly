import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { outputRoot, screenFile, screenView } from "./catalogue-paths";
import type { Viewport } from "./catalogue-paths";

/**
 * The operator's notice bar over the viewer, measured in Chromium: on a
 * phone, Close keeps its whole touch target inside the bar and after the
 * text; in the Mac window, the bar keeps clear of the native window buttons
 * at either edge; and without the notice, the viewer fills the window also
 * in an engine that does not register custom properties.
 */

/** The boxes of the bar, its glyph, its text and Close. */
async function boxes(page: Page) {
  const box = async (selector: string) => {
    const found = await page.locator(selector).first().boundingBox();
    if (!found) throw new Error("[mockups/tests] no box for " + selector);
    return found;
  };
  return {
    bar: await box(".fo-operator-notice"),
    glyph: await box(".fo-operator-notice-glyph"),
    text: await box(".fo-operator-notice-text"),
    close: await box('.fo-operator-notice-close [role="button"]'),
  };
}

/** Open the notice drawing at one window size. */
async function notice(
  page: Page,
  viewport: Viewport,
  size: { width: number; height: number },
  path = "app/viewer/branch/notice",
) {
  await page.setViewportSize(size);
  await page.goto(pathToFileURL(screenFile(path, viewport)).href);
  await expect(page.locator(".fo-operator-notice")).toBeVisible();
}

for (const width of [390, 360, 700])
  test(`on a ${width}px phone Close keeps a 44px target inside the bar, after the text, at its end`, async ({
    page,
  }) => {
    await notice(page, "mobile", { width, height: 844 });
    const { bar, text, close } = await boxes(page);
    expect(close.height).toBeGreaterThanOrEqual(44);
    expect(close.y).toBeGreaterThanOrEqual(bar.y);
    expect(close.y + close.height).toBeLessThanOrEqual(bar.y + bar.height);
    expect(close.x + close.width).toBeLessThanOrEqual(bar.x + bar.width);
    expect(text.x + text.width).toBeLessThanOrEqual(close.x);
    expect(bar.x + bar.width - (close.x + close.width)).toBe(8);
    const viewer = await page.locator(".fo-viewer-screen").boundingBox();
    expect(viewer?.y).toBe(bar.y + bar.height);
    expect((viewer?.y ?? 0) + (viewer?.height ?? 0)).toBe(844);
  });

for (const [viewport, width] of [
  ["mobile", 700],
  ["desktop", 1440],
] as const)
  for (const [edge, start, end] of [
    ["start", 80, 0],
    ["end", 0, 80],
  ] as const)
    test(`in a ${width}px Mac window the bar keeps clear of the window buttons at the ${edge}`, async ({
      page,
    }) => {
      await notice(page, viewport, { width, height: 900 });
      await page.evaluate(
        ([left, right]) => {
          const root = document.documentElement.style;
          root.setProperty("--fo-window-inset", left + "px");
          root.setProperty("--fo-window-inset-end", right + "px");
        },
        [start, end],
      );
      const { glyph, close } = await boxes(page);
      expect(glyph.x).toBeGreaterThanOrEqual(start);
      expect(close.x + close.width).toBeLessThanOrEqual(width - end);
    });

test("on a phone a bar without Close is as high as its text, and the viewer fills the rest", async ({
  page,
}) => {
  await notice(
    page,
    "mobile",
    { width: 390, height: 844 },
    "app/viewer/branch/notice/red",
  );
  await expect(page.locator(".fo-operator-notice-close")).toHaveCount(0);
  const bar = await page.locator(".fo-operator-notice").boundingBox();
  expect(bar?.height).toBe(36);
  const viewer = await page.locator(".fo-viewer-screen").boundingBox();
  expect(viewer?.y).toBe(36);
  expect((viewer?.y ?? 0) + (viewer?.height ?? 0)).toBe(844);
});

test("without the notice the viewer fills the window, also where no custom property is registered", async ({
  page,
}) => {
  // The output is served from one origin, so the page can read its own
  // stylesheets' rules, which a file document cannot.
  const origin = "http://notice.test/";
  await page.route(origin + "**", (route) =>
    route.fulfill({
      path: resolve(
        outputRoot,
        new URL(route.request().url()).pathname.slice(1),
      ),
    }),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(origin + screenView("app/viewer/branch", "desktop"));
  await expect(page.locator(".fo-viewer-screen")).toBeVisible();
  // An engine without `@property` reads each registration as nothing.
  const removed = await page.evaluate(() => {
    let count = 0;
    const strip = (owner: CSSStyleSheet | CSSGroupingRule) => {
      const rules = owner.cssRules;
      for (let index = rules.length - 1; index >= 0; index -= 1) {
        const rule = rules[index];
        if (rule instanceof CSSPropertyRule) {
          owner.deleteRule(index);
          count += 1;
        } else if (rule instanceof CSSImportRule && rule.styleSheet)
          strip(rule.styleSheet);
        else if (rule instanceof CSSGroupingRule) strip(rule);
      }
    };
    for (const sheet of document.styleSheets) strip(sheet);
    return count;
  });
  expect(removed).toBeGreaterThan(0);
  const height = await page
    .locator(".fo-viewer-screen")
    .evaluate((screen) => screen.getBoundingClientRect().height);
  expect(height).toBe(900);
});
