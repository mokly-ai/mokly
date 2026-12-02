import { expect, type Locator, type Page } from "@playwright/test";

import { viewportOffset } from "./comparison_scroll.js";
import {
  comparisonSection,
  openComparison,
  paneFrame,
  sharedViewports,
} from "./comparison_sections.js";
import { comparisonPaths, test } from "./comparison_test.js";

async function centre(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/** The page offsets of Side by side's two shared viewports. */
async function offsets(section: Locator): Promise<number[]> {
  const viewports = await sharedViewports(section).all();
  return Promise.all(
    viewports.map(async (viewport) => (await viewportOffset(viewport)).y),
  );
}

/** The top of a pane's frame on the page, which a pan of the canvas moves. */
async function top(page: Page, frame: Locator): Promise<number> {
  return Math.round((await frame.boundingBox())!.y);
}

test("the wheel over the panes of an inactive comparison frame pans the canvas, and a press in Before lets the wheel over Current scroll both", async ({
  page,
}) => {
  await openComparison(
    page,
    comparisonPaths.changed,
    "desktop",
    "Side by side",
  );
  const desktop = comparisonSection(page, "desktop");
  const before = paneFrame(desktop, "before");
  const after = paneFrame(desktop, "after");
  await expect(sharedViewports(desktop)).toHaveCount(2);
  const start = await top(page, after);

  // No frame is active, so the wheel pans the canvas and no pane scrolls.
  const current = await centre(after);
  await page.mouse.move(current.x, current.y);
  await page.mouse.wheel(0, -60);
  await expect.poll(() => top(page, after)).toBe(start + 60);
  expect(await offsets(desktop)).toEqual([0, 0]);

  // A press in Before makes the compared frame active, Current included.
  const earlier = await centre(before);
  await page.mouse.move(earlier.x, earlier.y);
  await page.mouse.down();
  await page.mouse.up();
  const pressed = await centre(after);
  await page.mouse.move(pressed.x, pressed.y);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => offsets(desktop)).toEqual([200, 200]);
  expect(await top(page, after)).toBe(start + 60);
});
