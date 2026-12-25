/**
 * What the canvas shows for the Changes section's compare modes, on the
 * copied comparison output, whose changed screen shows four frames. Side by
 * side shows a Before and Current pair for each shown frame, which the Frames
 * filter alone chooses. The canvas shows the chosen mode only while Browse is
 * the selected tab: Inspect shows the current frames, and a return to Browse
 * shows the mode again without a new comparison request.
 */

import { expect, type Page } from "@playwright/test";

import {
  comparisonDocumentRequests,
  frameFigure,
} from "./changes_section_ui.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  comparisonFrames,
  comparisonIndex,
  modeButton,
  showMode,
} from "./comparison_ui.js";
import { openChanges, openPanelTab } from "./panel_actions.js";
import { setFrames } from "./workspace_actions.js";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Each shown frame's label, then its row and column by its place on the page. */
function placedFrames(page: Page): Promise<string[]> {
  return page
    .locator("[data-mokly-stage] figure")
    .filter({ visible: true })
    .evaluateAll((figures) => {
      const boxes = figures.map((figure) => figure.getBoundingClientRect());
      const places = (of: (box: DOMRect) => number) =>
        [...new Set(boxes.map((box) => Math.round(of(box))))].sort(
          (first, second) => first - second,
        );
      const rows = places((box) => box.top);
      const columns = places((box) => box.left);
      return figures.map((figure, index) => {
        const box = boxes[index]!;
        const label = figure.querySelector("figcaption")!.textContent;
        return `${label.replace(/\s*\d+ × \d+$/u, "")} @ ${rows.indexOf(Math.round(box.top))},${columns.indexOf(Math.round(box.left))}`;
      });
    });
}

test("Side by side shows a pair for each shown frame, and the Frames filter alone chooses the frames", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await openChanges(page);
  await showMode(page, "Side by side", 8);
  await expect(page.getByRole("group", { name: "Compared frame" })).toHaveCount(
    0,
  );
  await expect
    .poll(() => placedFrames(page))
    .toEqual([
      "Before Desktop · Light @ 0,0",
      "Current Desktop · Light @ 0,1",
      "Before Mobile · Light @ 0,2",
      "Current Mobile · Light @ 0,3",
      "Before Desktop · Dark @ 1,0",
      "Current Desktop · Dark @ 1,1",
      "Before Mobile · Dark @ 1,2",
      "Current Mobile · Dark @ 1,3",
    ]);
  for (const frame of await comparisonFrames(page).all())
    await expect(
      frame
        .contentFrame()
        .getByRole("heading", { name: /^(?:Before|After) screen$/u }),
    ).toBeVisible();

  await setFrames(page, { desktop: false, light: false });
  await expect(comparisonFrames(page)).toHaveCount(2);
  await expect
    .poll(() => placedFrames(page))
    .toEqual(["Before Mobile · Dark @ 0,0", "Current Mobile · Dark @ 0,1"]);
});

test("a set that opens in Side by side gives a row that does not compare the size of its document", async ({
  page,
}) => {
  const fresh = page
    .locator("[data-mokly-stage] figure")
    .filter({ hasText: /^Fresh · Light/u, visible: true });
  const height = () =>
    fresh
      .locator("iframe")
      .evaluate((frame: HTMLIFrameElement) => frame.offsetHeight);
  await page.goto(`/view/${comparisonPaths.component}/`);
  await expect.poll(height).toBeLessThan(400);
  const current = await height();
  await page.goto(`/view/${comparisonPaths.component}/?comparison=side`);
  await expect(comparisonFrames(page)).not.toHaveCount(0);
  await expect.poll(height).toBe(current);
});

test("Inspect shows the current frames while Overlay stays chosen, and a return to Browse shows Overlay without a new comparison request", async ({
  page,
  request,
  baseURL,
}) => {
  const index = await comparisonIndex(request, baseURL);
  const documents = comparisonDocumentRequests(page, index.comparisonUrl);
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await openChanges(page);
  // Overlay shows both versions in each of the four frames.
  await showMode(page, "Overlay", 8);
  await expect.poll(documents).toBe(8);

  await openPanelTab(page, "Inspect");
  await expect(comparisonFrames(page)).toHaveCount(0);
  for (const label of [
    "Desktop · Light",
    "Mobile · Light",
    "Desktop · Dark",
    "Mobile · Dark",
  ])
    await expect(
      frameFigure(page, label)
        .locator("iframe")
        .contentFrame()
        .getByRole("heading", { name: "After screen" }),
    ).toBeVisible();

  await openChanges(page);
  await expect(modeButton(page, "Overlay")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(comparisonFrames(page)).toHaveCount(8);
  for (const frame of await comparisonFrames(page).all())
    await expect(
      frame
        .contentFrame()
        .getByRole("heading", { name: /^(?:Before|After) screen$/u }),
    ).toBeVisible();
  expect(documents()).toBe(8);
});
