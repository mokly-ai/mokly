/**
 * Helpers for the switch between two screens: a screen's frames keep their
 * `<iframe>` elements, so a test holds the element of a frame before the
 * switch and checks that the frame still has it, and reads the heading of the
 * page that the element shows, also while the new page waits.
 */

import {
  expect,
  type ElementHandle,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";

/** Hold each read of `pattern` until the test lets it through. */
export async function hold(
  page: Page,
  pattern: string | RegExp,
): Promise<Route[]> {
  const held: Route[] = [];
  await page.route(pattern, (route) => {
    held.push(route);
  });
  return held;
}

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
export function shownHeading(
  element: ElementHandle<HTMLIFrameElement>,
): Promise<string | null> {
  return element.evaluate(
    (frame) => frame.contentDocument?.querySelector("h1")?.textContent ?? null,
  );
}

/** The address of the page that the element shows. */
export function shownAddress(
  element: ElementHandle<HTMLIFrameElement>,
): Promise<string | null> {
  return element.evaluate((frame) => {
    try {
      return frame.contentWindow?.location.pathname ?? null;
    } catch {
      return null;
    }
  });
}

/** The number of entries in the page's session history. */
export function historyLength(page: Page): Promise<number> {
  return page.evaluate(() => window.history.length);
}

/**
 * Expect `frame` to keep `element`, ready, with the page whose heading is
 * `heading`.
 */
export async function expectShown(
  frame: Locator,
  element: ElementHandle<HTMLIFrameElement>,
  heading: string,
): Promise<void> {
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  expect(await sameElement(frame, element)).toBe(true);
  await expect.poll(() => shownHeading(element)).toBe(heading);
}

/**
 * The count of pixels that differ between two PNG pictures of one size by
 * more than an edge blend: a raster of a frame's layer can blend the edge
 * pixels of a shape a few levels differently, which is no change on screen.
 * A blank page differs over most of its pixels.
 */
export async function changedPixels(
  page: Page,
  before: Buffer,
  after: Buffer,
): Promise<number> {
  const blank = await page.context().newPage();
  try {
    return await blank.evaluate(
      async ([first, second]) => {
        const pixels = async (data: string) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${data}`)).blob(),
          );
          const canvas = new OffscreenCanvas(image.width, image.height);
          const context = canvas.getContext("2d")!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        };
        const [a, b] = await Promise.all([pixels(first), pixels(second)]);
        if (a.length !== b.length) return Number.POSITIVE_INFINITY;
        let changed = 0;
        for (let index = 0; index < a.length; index += 4)
          for (let channel = 0; channel < 4; channel += 1)
            if (Math.abs(a[index + channel]! - b[index + channel]!) > 24) {
              changed += 1;
              break;
            }
        return changed;
      },
      [before.toString("base64"), after.toString("base64")] as const,
    );
  } finally {
    await blank.close();
  }
}
