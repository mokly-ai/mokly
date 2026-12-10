import { expect, type Locator, type Page } from "@playwright/test";

import { appearance } from "./appearance_assertions.js";
import { test } from "./browser_test.js";

const GUIDE = "/view/example/workspace-guide/";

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
  await page.goto(GUIDE);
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

/** The veils of the canvas's frames, in the canvas's order. */
function veils(page: Page): Locator {
  return page.locator("[data-mokly-stage] .mbk-canvas-frame-veil");
}

/**
 * The opacity of each frame's veil, in the canvas's order: `"1"` over a
 * dimmed frame, whose veil's colour holds the strength, and `"0"` over a
 * clear frame.
 */
function veilOpacities(page: Page): Promise<string[]> {
  return veils(page).evaluateAll((elements) =>
    elements.map((element) => getComputedStyle(element).opacity),
  );
}

/** The order of a frame's veil among the canvas's veils. */
function veilIndex(frame: Locator): Promise<number> {
  return frame.evaluate((element) =>
    [
      ...document.querySelectorAll("[data-mokly-stage] .mbk-canvas-frame-veil"),
    ].indexOf(
      element.closest("figure")!.querySelector(".mbk-canvas-frame-veil")!,
    ),
  );
}

/** A computed colour as its 0 to 255 channels and its alpha. */
interface Colour {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}

/**
 * Parse a computed colour, which Chrome gives as `rgb()`, `rgba()` or, for a
 * mix, `color(srgb …)` with channels from 0 to 1. The channels round to whole
 * steps and the alpha to hundredths, so each form of one colour compares
 * equal.
 */
function colour(value: string): Colour {
  const number = "(-?[\\d.]+(?:e-?\\d+)?)";
  const srgb = new RegExp(
    `^color\\(srgb ${number} ${number} ${number}(?: / ${number})?\\)$`,
    "u",
  ).exec(value);
  const rgb = new RegExp(
    `^rgba?\\(${number}, ${number}, ${number}(?:, ${number})?\\)$`,
    "u",
  ).exec(value);
  const match = srgb ?? rgb;
  if (!match) throw new Error(`Unexpected computed colour: ${value}`);
  const scale = srgb ? 255 : 1;
  const [red, green, blue] = match
    .slice(1, 4)
    .map((channel) => Math.round(Number(channel) * scale));
  const alpha = Math.round(Number(match[4] ?? 1) * 100) / 100;
  return { red: red!, green: green!, blue: blue!, alpha };
}

/** The computed background colour of a frame's veil. */
async function veilColour(frame: Locator): Promise<Colour> {
  return colour(
    await frame.evaluate(
      (element) =>
        getComputedStyle(
          element.closest("figure")!.querySelector(".mbk-canvas-frame-veil")!,
        ).backgroundColor,
    ),
  );
}

/** The computed background colour of the canvas. */
async function canvasColour(page: Page): Promise<Colour> {
  return colour(
    await page
      .locator("[data-mokly-stage]")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  );
}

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
  await expect.poll(() => paint("light")).toEqual(clear.light);
  await expect.poll(() => paint("dark")).toEqual(clear.dark);
  // The Frames filter hides the active frame, which stays active: no frame
  // dims while it is hidden, and the others dim again when it shows.
  await page.mouse.click(second.x, second.y);
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(dark)));
  const darkToggle = page.locator('input[data-frames-toggle="dark"]');
  await darkToggle.click();
  await expect.poll(() => veilOpacities(page)).toEqual(none);
  await darkToggle.click();
  await expect
    .poll(() => veilOpacities(page))
    .toEqual(dimmedBut(await veilIndex(dark)));
});
