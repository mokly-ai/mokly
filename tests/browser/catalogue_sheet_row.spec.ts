/**
 * The catalogue's current row on a phone: a link of the panel's sheet opens
 * another entry while the catalogue's sheet is closed, and the catalogue then
 * opens with that entry's row in view, once.
 */

import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  clickToolbar,
  selection,
  WELCOME,
} from "./canvas_selection_actions.js";
import { passRenderingUpdates } from "./page_settling.js";
import {
  closeOpenSheet,
  openCatalogueSheet,
  openPanelSheet,
  openPanelTab,
  viewportFrame,
} from "./workspace_actions.js";

test("on a phone, the catalogue opens at the row of an entry that a link opened while the catalogue was closed, and then keeps the reader's place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await page.goto(WELCOME);
  const frame = viewportFrame("mobile");
  await expect(page.locator(frame)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  // The chip of the selected Toolbar opens the Toolbar's own page.
  await openPanelTab(page, "Inspect");
  await closeOpenSheet(page);
  await clickToolbar(page, frame);
  await openPanelSheet(page);
  await selection(page)
    .getByRole("link", { name: "Toolbar", exact: true })
    .click();
  await expect(page).toHaveURL(/\/view\/example\/components\/toolbar\/$/u);

  const catalogue = page.getByRole("navigation", { name: "Catalogue" });
  const row = catalogue.locator('a[aria-current="page"]');
  await expect(row).toBeHidden();
  await openCatalogueSheet(page);
  await expect(row).toContainText("Toolbar");
  await expect(row).toBeInViewport({ ratio: 1 });

  // The reader's own scroll then holds through a close and an open. The
  // scroller is the nearest ancestor of the row that scrolls.
  const offset = () =>
    row.evaluate((element) => {
      let box = element.parentElement;
      while (box && getComputedStyle(box).overflowY !== "auto")
        box = box.parentElement;
      return box!.scrollTop;
    });
  const details = catalogue.getByRole("link", { name: /^Details/u });
  await details.evaluate((element) => element.scrollIntoView());
  await expect(row).not.toBeInViewport({ ratio: 1 });
  const scrolled = await offset();
  expect(scrolled).toBeGreaterThan(0);
  await closeOpenSheet(page);
  await openCatalogueSheet(page);
  await expect(details).toBeInViewport();
  await passRenderingUpdates(page);
  expect(await offset()).toBe(scrolled);
});
