import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  crossOriginFixture,
  mountCrossFrame,
  type FrameTestWindow,
} from "./frame_adapter_fixture.js";
import { mountLocalFrame } from "./frame_adapter_local_fixture.js";

let fixture: Awaited<ReturnType<typeof crossOriginFixture>>;
test.beforeAll(async () => {
  fixture = await crossOriginFixture({
    body: "<button>Frame action</button><div style={{height:3000}} />",
  });
});
test.afterAll(async () => fixture?.close());

const scrolls = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as FrameTestWindow).frameEvents
      .filter(({ type }) => type === "canvas-scroll")
      .reduce((sum, event) => sum + ("deltaY" in event ? event.deltaY : 0), 0),
  );

const presses = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as FrameTestWindow).frameEvents.filter(
        ({ type }) => type === "canvas-press",
      ).length,
  );

const forward = (page: Page, value: boolean) =>
  page.evaluate(
    (value) =>
      (window as unknown as FrameTestWindow).mounted.canvasScroll!(value),
    value,
  );

for (const [name, mount] of [
  ["cross-origin", mountCrossFrame],
  ["same-origin", mountLocalFrame],
] as const) {
  test(`${name} canvas scroll takes the plain wheel from the page until it is turned off`, async ({
    page,
  }) => {
    await mount(page, fixture, undefined, undefined, true);
    const button = page
      .frameLocator("#frame")
      .getByRole("button", { name: "Frame action" });
    await expect(button).toBeVisible();
    const scrollY = () =>
      button.evaluate((element) => element.ownerDocument.defaultView!.scrollY);
    const frame = (await page.locator("#frame").boundingBox())!;
    await page.mouse.move(frame.x + 100, frame.y + 100);

    await forward(page, true);
    await page.mouse.wheel(0, 90);
    await expect.poll(() => scrolls(page)).toBe(90);
    expect(await scrollY()).toBe(0);

    await button.click();
    await expect.poll(() => presses(page)).toBe(1);

    await forward(page, false);
    await page.mouse.wheel(0, 70);
    await expect.poll(scrollY).toBeGreaterThan(0);
    expect(await scrolls(page)).toBe(90);
  });

  test(`${name} scrollBy moves the page by a distance in either direction`, async ({
    page,
  }) => {
    await mount(page, fixture, undefined, undefined, true);
    const button = page
      .frameLocator("#frame")
      .getByRole("button", { name: "Frame action" });
    await expect(button).toBeVisible();
    const scrollY = () =>
      button.evaluate((element) => element.ownerDocument.defaultView!.scrollY);
    const scrollBy = (deltaY: number) =>
      page.evaluate(
        (deltaY) =>
          (window as unknown as FrameTestWindow).mounted.scrollBy!(deltaY),
        deltaY,
      );
    await scrollBy(120);
    await expect.poll(scrollY).toBe(120);
    await scrollBy(-50);
    await expect.poll(scrollY).toBe(70);
  });
}
