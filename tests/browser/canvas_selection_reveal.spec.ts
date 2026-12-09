/**
 * A request to show the canvas selection scrolls Inspect's details, which
 * scroll apart from the Layers tree, to their Selection section, and only the
 * details: the shell around them and the host's page stay in place. A
 * request that a selection in the Browse tab raises, such as a Variants
 * row's, leaves the Browse tab where the reader scrolled it, and Inspect
 * shows Selection at the top of its details once the reader opens it.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  clickToolbar,
  openWelcome,
  selection,
} from "./canvas_selection_actions.js";
import { passRenderingUpdates } from "./page_settling.js";
import {
  canvasFrame,
  openInspectFold,
  openPanelTab,
} from "./workspace_actions.js";

/** The panel's scroller, which scrolls the body of the Browse tab. */
const panelScroller = (page: Page) =>
  page.locator('[data-floating-panel="right"] [data-floating-scroll]');

/**
 * Inspect's details under the Layers tree, which scroll apart from it. The
 * region has no role of its own, so its class finds it.
 */
const inspectDetails = (page: Page) => page.locator(".mbk-inspect-details");

/**
 * Where Selection stands, and each element around it that scrolled: Selection
 * reaches the top of the details' scroller, or the scroller rests at its own
 * top with Selection below its padding.
 */
function selectionPlace(page: Page): Promise<string[]> {
  return selection(page).evaluate((section) => {
    const moved: string[] = [];
    const scroller = section.closest(".mbk-inspect-details")!;
    const margin =
      Number.parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
    const offset =
      section.getBoundingClientRect().top -
      scroller.getBoundingClientRect().top -
      scroller.clientTop;
    const atTop =
      Math.abs(offset - margin) < 1 ||
      (scroller.scrollTop === 0 && offset >= 0);
    for (let at = section.parentElement; at; at = at.parentElement) {
      if (at === scroller) moved.push(`Selection at top ${atTop}`);
      else if (at.scrollTop !== 0 || at.scrollLeft !== 0)
        moved.push(at.className);
    }
    if (window.scrollY !== 0 || window.scrollX !== 0) moved.push("window");
    return moved;
  });
}

test("a click that reveals Selection scrolls Inspect's details alone, and the shell stays in place", async ({
  page,
}) => {
  await openWelcome(page);
  // A host page that scrolls, as the cloud app's does, around a shell whose
  // Inspect details the reader scrolled past Selection, with their folds
  // open.
  await page.setViewportSize({ width: 1440, height: 560 });
  await page.evaluate(() => {
    const below = document.createElement("div");
    below.style.height = "600px";
    document.body.append(below);
  });
  for (const fold of ["props", "usage"] as const)
    await openInspectFold(page, fold);
  const scroller = inspectDetails(page);
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  expect(
    await scroller.evaluate((element) => element.scrollTop),
  ).toBeGreaterThan(0);
  await clickToolbar(page, canvasFrame("desktop", "dark"));
  await expect(
    selection(page).getByRole("link", { name: "Toolbar", exact: true }),
  ).toBeVisible();
  // The details' own scroller brings Selection to its top, as far as it can
  // move; no element around it moves, and the page does not.
  await expect
    .poll(() => selectionPlace(page))
    .toEqual(["Selection at top true"]);
});

test("a Variants row pressed in the Browse tab keeps its place, and Inspect then shows Selection at its top", async ({
  page,
}) => {
  // A short window, so the Browse tab scrolls to reach Variants.
  await page.setViewportSize({ width: 1440, height: 520 });
  await page.goto("/view/example/components/action/");
  const scroller = panelScroller(page);
  // First the reader selects a frame in Inspect, opens Props and Usage, and
  // scrolls the details to their end, away from Selection. Inspect then
  // opens away from Selection unless a later request scrolls it.
  await openPanelTab(page, "Inspect");
  await page
    .getByRole("button", { name: "Disabled · Light", exact: true })
    .click();
  await expect(selection(page)).toContainText("Frame");
  for (const fold of ["props", "usage"] as const)
    await openInspectFold(page, fold);
  await inspectDetails(page).evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => selectionPlace(page))
    .toEqual(["Selection at top false"]);

  await openPanelTab(page, "Browse");
  const row = page.locator(
    '[data-inspect-section="variants"] [data-inspect-variant="example/components/action"]',
  );
  await expect(row).toBeVisible();
  // Scroll the panel until Variants stands at its top, as a reader does.
  await scroller.evaluate((element) => {
    const variants = element.querySelector('[data-inspect-section="variants"]');
    element.scrollTop +=
      variants!.getBoundingClientRect().top -
      element.getBoundingClientRect().top;
  });
  const scrolled = await scroller.evaluate((element) => element.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  const before = (await row.boundingBox())!.y;
  // The row of the set's own example selects its frame in place.
  await row.click();
  await expect(
    page.locator(
      '.mbk-canvas-frame[data-selected] iframe[data-workspace-variant="example/components/action"]',
    ),
  ).toHaveCount(1);
  await passRenderingUpdates(page);
  expect(await scroller.evaluate((element) => element.scrollTop)).toBe(
    scrolled,
  );
  expect((await row.boundingBox())!.y).toBe(before);

  await openPanelTab(page, "Inspect");
  await expect
    .poll(() => selectionPlace(page))
    .toEqual(["Selection at top true"]);
});
