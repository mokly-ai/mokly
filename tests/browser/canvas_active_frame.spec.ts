import { expect, type Locator, type Page } from "@playwright/test";

import { appearance } from "./appearance_assertions.js";
import { test } from "./browser_test.js";
import {
  canvasColour,
  veilColour,
  veilIndex,
  veilOpacities,
  veils,
} from "./canvas_veils.js";
import { untilLive } from "./frame_address.js";
import { framesToggle } from "./panel_parts.js";
import { changedPixels } from "./screen_switch_pixels.js";
import { canvasFrame } from "./workspace_actions.js";

/** A page, whose one frame stands on a canvas that pans. */
const PAGE = "/view/example/getting-started/";

function section(page: Page): Locator {
  return page.locator("[data-mokly-stage] .mbk-canvas-section");
}

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!;
}

/** The stage: the canvas between the floating panels and above the zoom pill. */
function stageArea(page: Page) {
  return page
    .locator("[data-mokly-stage] .mbk-canvas-stage")
    .evaluate((element) => {
      const { height, width, x, y } = element.getBoundingClientRect();
      return { height, width, x, y };
    });
}

/**
 * The box of the first paragraph of a frame's document that shows whole in
 * the frame, below `top`.
 */
async function shownParagraph(reading: Locator, top: number) {
  const frame = await box(reading);
  for (const paragraph of await reading.contentFrame().locator("p").all()) {
    const bounds = await box(paragraph);
    if (
      bounds.y > Math.max(top, frame.y) + 8 &&
      bounds.y + bounds.height < frame.y + frame.height - 8
    )
      return bounds;
  }
  throw new Error("No paragraph shows whole in the frame");
}

test("the wheel pans the canvas around and over the frames, and scrolls the document of the frame that a press activates", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto(PAGE);
  const reading = page.locator("[data-mokly-stage] iframe");
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  const scrollY = () =>
    reading.evaluate(
      (element: HTMLIFrameElement) => element.contentWindow?.scrollY ?? 0,
    );
  const sectionY = async () => Math.round((await box(section(page))).y);
  const stage = await stageArea(page);
  const start = await sectionY();
  const empty = { x: stage.x + 8, y: stage.y + stage.height / 2 };
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.wheel(0, -60);
  await expect.poll(sectionY).toBe(start + 60);
  // No frame is active, so the wheel over the frame pans the canvas too,
  // and the document keeps its place.
  const document = await box(reading);
  await page.mouse.move(document.x + document.width / 2, document.y + 100);
  await page.mouse.wheel(0, -40);
  await expect.poll(sectionY).toBe(start + 100);
  expect(await scrollY()).toBe(0);
  // A press in the document activates its frame and still reaches the page:
  // a double click selects a word of the script-free document.
  const text = await shownParagraph(reading, stage.y);
  const point = { x: text.x + 12, y: text.y + text.height / 2 };
  await page.mouse.dblclick(point.x, point.y);
  await expect
    .poll(() =>
      reading.evaluate(
        (element: HTMLIFrameElement) =>
          element.contentDocument?.getSelection()?.toString() ?? "",
      ),
    )
    .not.toBe("");
  await page.mouse.wheel(0, 400);
  await expect.poll(scrollY).toBeGreaterThan(0);
  expect(await sectionY()).toBe(start + 100);
  // A click on the empty canvas ends the active frame, and the wheel over
  // the frame pans the canvas again.
  await page.mouse.click(empty.x, empty.y);
  const scrolled = await scrollY();
  await page.mouse.move(point.x, point.y);
  await page.mouse.wheel(0, -50);
  await expect.poll(sectionY).toBe(start + 150);
  expect(await scrollY()).toBe(scrolled);
});

/**
 * A small area inside a frame's document, away from its label, its ring and
 * the press points near the lower edge.
 */
async function documentArea(frame: Locator) {
  const bounds = await box(frame);
  return {
    x: Math.round(bounds.x + bounds.width / 4),
    y: Math.round(bounds.y + bounds.height / 3),
    width: 16,
    height: 16,
  };
}

/** A point near the middle of the lower edge of a frame's document. */
async function pressPoint(frame: Locator) {
  const bounds = await box(frame);
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height - 12 };
}

test("a press in a frame dims every other frame, a press on a dimmed frame moves the dimming, Escape clears it, and a hidden active frame dims none", async ({
  page,
}) => {
  await page.goto("/view/example/screens/welcome/");
  const frame = (scheme: string) =>
    page.locator(
      `[data-mokly-stage] iframe[data-workspace-frame="desktop"][data-workspace-color-scheme="${scheme}"]`,
    );
  const light = frame("light");
  const dark = frame("dark");
  await expect(light).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(dark).toHaveAttribute("data-mokly-frame-state", "ready");
  // A live frame paints its live render once its runtime replaces the body.
  await untilLive(light);
  await untilLive(dark);
  const count = await veils(page).count();
  expect(count).toBeGreaterThan(2);
  const dimmedBut = (clear: number) =>
    Array.from({ length: count }, (_, at) => (at === clear ? "0" : "1"));
  const none = Array.from({ length: count }, () => "0");
  // No frame is active on arrival, so no frame dims. Each frame's document
  // paints clear.
  await expect.poll(() => veilOpacities(page)).toEqual(none);
  const areas = {
    light: await documentArea(light),
    dark: await documentArea(dark),
  };
  const paint = (scheme: keyof typeof areas) =>
    page.screenshot({ clip: areas[scheme] });
  const clear = { light: await paint("light"), dark: await paint("dark") };
  const first = await pressPoint(light);
  await page.mouse.click(first.x, first.y);
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(light)));
  expect(await paint("dark")).not.toEqual(clear.dark);
  // The veil is the canvas colour, stronger over a frame whose scheme matches
  // the Light appearance than over a Dark frame.
  expect((await appearance(page)).scheme).toBe("light");
  const canvas = await canvasColour(page);
  expect(canvas.alpha).toBe(1);
  expect(await veilColour(light)).toEqual({ ...canvas, alpha: 0.4 });
  expect(await veilColour(dark)).toEqual({ ...canvas, alpha: 0.25 });
  // The veil of a dimmed frame takes no input: the point over it hits the
  // frame's document, so a press there reaches the page and activates it.
  const second = await pressPoint(dark);
  expect(
    await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.localName,
      second,
    ),
  ).toBe("iframe");
  await page.mouse.click(second.x, second.y);
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(dark)));
  expect(await paint("light")).not.toEqual(clear.light);
  // Escape ends the active frame, so no frame dims, and each document paints
  // clear again.
  await page.keyboard.press("Escape");
  await expect.poll(() => veilOpacities(page)).toEqual(none);
  // A live frame's document paints in its own process, whose raster can
  // blend the edge pixels of a shape a few levels differently, as
  // `changedPixels` says, and that is no change on screen.
  await expect
    .poll(async () => changedPixels(page, clear.light, await paint("light")))
    .toBe(0);
  await expect
    .poll(async () => changedPixels(page, clear.dark, await paint("dark")))
    .toBe(0);
  // The Frames filter hides the active frame, which stays active: no frame
  // dims while it is hidden, and the others dim again when it shows.
  await page.mouse.click(second.x, second.y);
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(dark)));
  const darkToggle = framesToggle(page, "dark");
  await darkToggle.click();
  await expect.poll(() => veilOpacities(page)).toEqual(none);
  await darkToggle.click();
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(dark)));
});

test("the Frames filter clears dimming only when it hides the active frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const variant = "example/components/action/disabled";
  const variantFrame = `${canvasFrame("desktop")}[data-workspace-variant="${variant}"]`;
  for (const [entry, selector, filter, hidesActive] of [
    [variant, variantFrame, "light", true],
    ["example/screens/welcome", canvasFrame("mobile"), "mobile", true],
    [variant, variantFrame, "dark", false],
  ] as const) {
    await page.goto(`/view/${entry}/`);
    const active = page.locator(selector);
    await expect(active).toHaveAttribute("data-mokly-frame-state", "ready");
    const index = await veilIndex(active);
    const count = await veils(page).count();
    expect(count).toBeGreaterThan(2);
    expect(index).toBeGreaterThanOrEqual(0);
    const dimmed = Array.from({ length: count }, (_, position) =>
      position === index ? "0" : "1",
    );
    const point = await pressPoint(active);
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => veilOpacities(page)).toEqual(dimmed);

    await framesToggle(page, filter).uncheck();
    await expect
      .poll(() => veilOpacities(page))
      .toEqual(hidesActive ? dimmed.map(() => "0") : dimmed);
  }
});

test("after the wheel pans the canvas, the documents of the frames that are not active take no pointer input until the pointer moves", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto(PAGE);
  const reading = page.locator("[data-mokly-stage] iframe");
  await expect(reading).toHaveAttribute("data-mokly-frame-state", "ready");
  const pointerEvents = () =>
    reading.evaluate((element) => getComputedStyle(element).pointerEvents);
  const stage = await stageArea(page);
  const empty = { x: stage.x + 8, y: stage.y + stage.height / 2 };
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.wheel(0, -40);
  await expect.poll(pointerEvents).toBe("none");
  await page.mouse.move(empty.x + 4, empty.y);
  await expect.poll(pointerEvents).toBe("auto");
  // The active frame keeps its input, so its document still scrolls.
  const text = await shownParagraph(reading, stage.y);
  await page.mouse.click(text.x + 12, text.y + text.height / 2);
  await page.mouse.move(empty.x, empty.y);
  await page.mouse.wheel(0, -40);
  await expect.poll(pointerEvents).toBe("auto");
});
