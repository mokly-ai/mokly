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
  drawnSelection,
  openWelcome,
  primaryAction,
  selection,
  selectionValue,
  toolbar,
  WELCOME,
} from "./canvas_selection_actions.js";
import { passRenderingUpdates } from "./page_settling.js";
import {
  canvasFrame,
  closeOpenSheet,
  expectFrameTakesInput,
  openPanelSheet,
  openPanelTab,
  viewportFrame,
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
  // Inspect details the reader scrolled to the end of a selection.
  await page.setViewportSize({ width: 1440, height: 560 });
  await page.evaluate(() => {
    const below = document.createElement("div");
    below.style.height = "600px";
    document.body.append(below);
  });
  await clickToolbar(page);
  await expect(toolbar(page)).toBeVisible();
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
  // First the reader selects an element in Inspect, and scrolls its details
  // to their end, away from Selection. Inspect then opens away from Selection
  // unless a later request scrolls it.
  await openPanelTab(page, "Inspect");
  const own = page.locator(
    `${canvasFrame("desktop")}[data-workspace-variant="example/components/action"]`,
  );
  await expectFrameTakesInput(own);
  await own
    .contentFrame()
    .getByRole("button", { name: "Continue", exact: true })
    .click();
  await expect(selectionValue(page, "data-element-tag")).toBeVisible();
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

test("on a phone, selections made while the panel's sheet is closed open Inspect at the last one, once", async ({
  page,
}) => {
  // A short phone, where the details of a selection pass their region.
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto(WELCOME);
  const frame = viewportFrame("mobile");
  await expect(page.locator(frame)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  const details = inspectDetails(page);
  const scrollToEnd = () =>
    details.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
  // The reader selects the Toolbar, scrolls its details to their end, and
  // closes the sheet.
  await openPanelTab(page, "Inspect");
  await closeOpenSheet(page);
  await clickToolbar(page, frame);
  await openPanelSheet(page);
  await scrollToEnd();
  await expect
    .poll(() => selectionPlace(page))
    .toEqual(["Selection at top false"]);
  await closeOpenSheet(page);

  // Two selections while the sheet is closed: the Action, then the Toolbar.
  await primaryAction(page, frame).click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await clickToolbar(page, frame);
  await expect(toolbar(page)).toBeVisible();
  await expect(details).toBeHidden();
  await openPanelSheet(page);
  await expect(
    selection(page).getByRole("link", { name: "Toolbar", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => selectionPlace(page))
    .toEqual(["Selection at top true"]);

  // The request is served: the reader's own scroll then holds, also through
  // another close and open of the sheet.
  await scrollToEnd();
  const scrolled = await details.evaluate((element) => element.scrollTop);
  expect(scrolled).toBeGreaterThan(0);
  await closeOpenSheet(page);
  await openPanelSheet(page);
  await expect(details).toBeVisible();
  await passRenderingUpdates(page);
  expect(await details.evaluate((element) => element.scrollTop)).toBe(scrolled);
});
