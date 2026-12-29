/**
 * A Markdown document on the canvas: the canvas holds it fixed, and the wheel
 * scrolls it from anywhere between the floating panels, without a press
 * first. The document is a current one, or a removed one's previous version.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { comparisonPaths, test as comparisonTest } from "./comparison_test.js";
import { comparisonIndex, snapshotOf } from "./comparison_ui.js";

const WIDE = { width: 1440, height: 480 };

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!;
}

const section = (page: Page) =>
  page.locator("[data-mokly-stage] .mbk-canvas-section");

const scrollY = (reading: Locator) =>
  reading.evaluate(
    (element: HTMLIFrameElement) => element.contentWindow!.scrollY,
  );

/** A point on the empty canvas, between the catalogue and the section. */
async function besideSection(page: Page) {
  const stage = await page
    .locator("[data-mokly-stage] .mbk-canvas-stage")
    .evaluate((element) => element.getBoundingClientRect().x);
  const placed = await box(section(page));
  expect(placed.x - stage).toBeGreaterThan(8);
  return { x: (stage + placed.x) / 2, y: placed.y + placed.height / 2 };
}

test("a Markdown document stays in its place, and the wheel scrolls it beside and over its frame", async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.goto("/view/example/workspace-guide/");
  const reading = page.locator("[data-mokly-stage] iframe");
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.getByRole("group", { name: "Zoom" })).toHaveCount(0);
  const placed = await box(section(page));
  // The section stands in line with the floating panels.
  const panel = await box(page.locator('[data-floating-panel="right"]'));
  expect(Math.abs(placed.y - panel.y)).toBeLessThanOrEqual(1);
  expect(
    Math.abs(placed.y + placed.height - (panel.y + panel.height)),
  ).toBeLessThanOrEqual(1);

  const beside = await besideSection(page);
  await page.mouse.move(beside.x, beside.y);
  await page.mouse.wheel(0, 90);
  await expect.poll(() => scrollY(reading)).toBe(90);
  const frame = await box(reading);
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => scrollY(reading)).toBe(150);

  // A zoom wheel, a zoom key and a drag leave the section and the scroll.
  for (const point of [
    beside,
    { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 },
  ]) {
    await page.mouse.move(point.x, point.y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
  }
  await page.keyboard.press("Equal");
  await page.mouse.move(beside.x, beside.y);
  await page.mouse.down();
  await page.mouse.move(beside.x + 10, beside.y + 60, { steps: 4 });
  await page.mouse.up();
  // The later wheel proves that the page has handled the earlier input.
  await page.mouse.wheel(0, -30);
  await expect.poll(() => scrollY(reading)).toBe(120);
  expect(await box(section(page))).toEqual(placed);
});

test("a document keeps 100% in the canvas that two wide panels and a short window leave", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/view/example/workspace-guide/");
  const reading = page.locator("[data-mokly-stage] iframe");
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  /** The frame's size on the page, and its zoom. */
  const drawn = async () => {
    const { width, height } = await box(reading);
    const own = await reading.evaluate(
      (frame: HTMLIFrameElement) => frame.offsetWidth,
    );
    return { width, height, zoom: width / own };
  };
  await page.setViewportSize({ width: 1024, height: 200 });
  await expect.poll(async () => (await drawn()).height).toBeGreaterThan(80);
  expect((await drawn()).zoom).toBe(1);
  // The frame ends in the window, so its last lines scroll into view.
  const short = await box(reading);
  expect(short.y + short.height).toBeLessThanOrEqual(200);

  await page.setViewportSize({ width: 1024, height: 768 });
  const separators = page.getByRole("separator", { name: /^Resize/ });
  await expect(separators).toHaveCount(2);
  for (const separator of await separators.all()) await separator.press("End");
  await expect.poll(async () => (await drawn()).width).toBeLessThan(80);
  const { height, width, zoom } = await drawn();
  expect(zoom).toBe(1);
  expect(width).toBeGreaterThan(20);
  expect(height).toBeGreaterThan(500);
});

test("the wheel scrolls a document that painted before its load ended", async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  // A hidden image holds the load, so the frame paints while it is inert.
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/held-image.svg", async (route) => {
    await held;
    await route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" />',
    });
  });
  await page.route("**/static/**/workspace-guide**", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "</body>",
      '<img hidden alt="" src="/held-image.svg"></body>',
    );
    await route.fulfill({ response, body });
  });
  const requested = page.waitForRequest("**/held-image.svg");
  await page.goto("/view/example/workspace-guide/", {
    waitUntil: "domcontentloaded",
  });
  await requested;
  const reading = page.locator("[data-mokly-stage] iframe");
  await expect(reading).toHaveAttribute("inert", "");
  await expect
    .poll(() =>
      reading.evaluate(
        (element: HTMLIFrameElement) =>
          element.contentWindow!.performance.getEntriesByName(
            "first-contentful-paint",
          ).length,
      ),
    )
    .toBe(1);
  finish();
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(reading).not.toHaveAttribute("inert");
  const frame = await box(reading);
  await page.mouse.move(frame.x + frame.width / 2, frame.y + frame.height / 2);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => scrollY(reading)).toBe(60);
});

comparisonTest(
  "the wheel beside a removed document scrolls its previous version",
  async ({ page, request, baseURL }) => {
    await page.setViewportSize(WIDE);
    const path = comparisonPaths.removedDocument;
    const snapshot = snapshotOf(await comparisonIndex(request, baseURL), path);
    await page.goto(`/view/${path}/?snapshot=${snapshot}`);
    const reading = page.locator("[data-mokly-preview] iframe");
    const body = reading.contentFrame().locator("body");
    await expect(body).toContainText("Historical document");
    await expect(page.getByRole("group", { name: "Zoom" })).toHaveCount(0);
    // The fixture's document is short, so the test makes it scroll.
    await body.evaluate((element) => {
      element.style.minHeight = "3000px";
    });
    const placed = await box(section(page));
    const beside = await besideSection(page);
    await page.mouse.move(beside.x, beside.y);
    await page.mouse.wheel(0, 90);
    await expect.poll(() => scrollY(reading)).toBe(90);
    expect(await box(section(page))).toEqual(placed);
  },
);
