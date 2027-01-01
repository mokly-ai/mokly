/**
 * Helpers for the switch between two screens. A frame loads the new page in
 * a new `<iframe>` element behind the old page's element, which stays as a
 * picture until the new page paints. A test reads the painted pixels of the
 * frame during the switch, holds a read of the new page, and reads the
 * heading of the page that an element shows.
 */

import {
  expect,
  type ElementHandle,
  type Locator,
  type Page,
} from "@playwright/test";

import { hold, holdLateFrames, letThrough } from "./page_clock.js";
import {
  changedPixels,
  frameClip,
  inkIn,
  nextPaint,
  recordPaint,
} from "./screen_switch_pixels.js";

/** The element that `frame` finds now, to compare with a later one. */
export async function frameElement(
  frame: Locator,
): Promise<ElementHandle<HTMLIFrameElement>> {
  const element = await frame.elementHandle();
  if (!element) throw new Error("No frame element");
  return element as ElementHandle<HTMLIFrameElement>;
}

/** Whether `frame` finds the same element as `element`. */
export function sameElement(
  frame: Locator,
  element: ElementHandle<HTMLIFrameElement>,
): Promise<boolean> {
  return frame.evaluate((now, before) => now === before, element);
}

/** The first heading of the page that the element shows. */
export async function shownHeading(
  element: ElementHandle<HTMLIFrameElement>,
): Promise<string | null> {
  const content = await element.contentFrame();
  return (
    (await content
      ?.evaluate(() => document.querySelector("h1")?.textContent ?? null)
      .catch(() => null)) ?? null
  );
}

/** The address of the page that the element shows, on any origin. */
export async function shownAddress(
  element: ElementHandle<HTMLIFrameElement>,
): Promise<string | null> {
  const content = await element.contentFrame();
  return (
    (await content?.evaluate(() => location.pathname).catch(() => null)) ?? null
  );
}

/**
 * The number of entries in the page's session history, the entries of its
 * frames included. The browser gives the number, because the page's own
 * `history.length` can lag behind: a frame that Chromium commits while the
 * page adds an entry sets it back to the number from before that entry.
 */
export async function historyLength(page: Page): Promise<number> {
  const session = await page.context().newCDPSession(page);
  const { entries } = await session.send("Page.getNavigationHistory");
  await session.detach();
  return entries.length;
}

/**
 * Expect `frame` to show its page whose heading is `heading`, ready, with no
 * picture of an earlier page over it.
 */
export async function expectShown(
  frame: Locator,
  heading: string,
): Promise<void> {
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(frame.contentFrame().locator("h1").first()).toHaveText(heading);
  await expect(frame.page().locator(PICTURES)).toHaveCount(0);
}

/**
 * Expect `frame` to find a new element, with `element`, the element of an
 * earlier page, gone from the page.
 */
export async function expectReplaced(
  frame: Locator,
  element: ElementHandle<HTMLIFrameElement>,
): Promise<void> {
  expect(await sameElement(frame, element)).toBe(false);
  await expect
    .poll(() => element.evaluate((old) => old.isConnected))
    .toBe(false);
}

/** Whether `element` is a picture that the stage shows over a new page. */
export function isPicture(
  page: Page,
  element: ElementHandle<HTMLIFrameElement>,
): Promise<boolean> {
  return page
    .locator(PICTURES)
    .evaluateAll(
      (pictures, element) =>
        pictures.includes(element) &&
        element.getAttribute("aria-hidden") === "true" &&
        element.hasAttribute("inert") &&
        element.tabIndex === -1 &&
        !element.hasAttribute("title") &&
        element.getAttributeNames().every((name) => !name.startsWith("data-")),
      element,
    );
}

/** The pictures of the stage that a frame shows over its new page. */
export const PICTURES = "[data-mokly-stage] .mbk-frag-picture";

/** What `expectPaintedSwitch` does and waits for. */
export interface PaintedSwitch {
  /** The switch, such as a click on a link or Back. */
  act: () => Promise<unknown>;
  /** The read of the new page that waits during the switch. */
  held: string | RegExp;
  /** The heading of the new page. */
  heading: string;
}

/**
 * Switch while a read of the new page waits. Until it goes through, the
 * frame paints the old page unchanged, over the new page's element. Then
 * the frame shows the new page, the picture goes, and no picture that the
 * page painted in between is blank. The page's late timer does not start, so
 * the frame does not become late while the test waits for the held read and
 * reads the frame, at any run speed. The page's clock, which `runClock`
 * installs, runs through the switch, so the handoff keeps the page's pace.
 */
export async function expectPaintedSwitch(
  page: Page,
  frame: Locator,
  { act, held: pattern, heading }: PaintedSwitch,
): Promise<void> {
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
  await nextPaint(page);
  const clip = await frameClip(frame);
  const before = await page.screenshot({ clip });
  const held = await hold(page, pattern);
  await holdLateFrames(page);
  const pictures = await recordPaint(page, async (paused) => {
    await act();
    await expect(page.locator(PICTURES).first()).toBeAttached();
    await expect.poll(() => held.length).toBeGreaterThan(0);
    const during = await paused(() => page.screenshot({ clip }));
    expect(await changedPixels(page, before, during)).toBe(0);
    await letThrough(page, pattern, held);
    await expect(frame.contentFrame().locator("h1").first()).toHaveText(
      heading,
    );
    await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
    await expect(page.locator(PICTURES)).toHaveCount(0);
    await nextPaint(page);
  });
  const ink = (await inkIn(page, pictures, clip)).filter(
    (count) => !Number.isNaN(count),
  );
  expect(ink.length).toBeGreaterThan(0);
  expect(ink.filter((count) => count < 40)).toEqual([]);
}

/**
 * Watch the page for a picture of an old page from now on. The function
 * that this gives says whether one showed at any moment.
 */
export async function watchPictures(
  page: Page,
): Promise<() => Promise<boolean>> {
  await page.evaluate((selector) => {
    const seen = { picture: false };
    (window as unknown as { seen: typeof seen }).seen = seen;
    new MutationObserver(() => {
      if (document.querySelector(selector)) seen.picture = true;
    }).observe(document.body, { childList: true, subtree: true });
  }, PICTURES);
  return () =>
    page.evaluate(
      () => (window as unknown as { seen: { picture: boolean } }).seen.picture,
    );
}
