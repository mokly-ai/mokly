import { expect, type Locator, type Page } from "@playwright/test";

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
