/**
 * Escape from a selected element, under the element selection and active
 * frame contracts, on the example's Welcome screen in Serve: each Escape
 * steps the selection up one level, from the Toolbar's primary Action's link
 * to its parent element, the Action, and the Toolbar that holds the Action,
 * and an Escape that steps up keeps the frame active, so the wheel over the
 * frame goes to its page and not to the canvas. The Escape that clears the
 * selection ends the active frame, and the wheel over the frame pans the
 * canvas again.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  drawnSelection,
  expectElementDetails,
  LINK_PADDING,
  openWelcome,
  primaryAction,
  toolbar,
} from "./canvas_selection_actions.js";
import { canvasFrame } from "./workspace_actions.js";

/** The place of the canvas's section on the page, which a pan moves. */
async function sectionY(page: Page): Promise<number> {
  const box = await page
    .locator("[data-mokly-stage] .mbk-canvas-section")
    .boundingBox();
  expect(box).not.toBeNull();
  return Math.round(box!.y);
}

test("an Escape that steps the selection up from an element keeps its frame active, and the Escape that clears the selection ends it", async ({
  page,
}) => {
  await openWelcome(page);
  const action = primaryAction(page);
  await action.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expectElementDetails(page);
  // The press of the click that selects the link makes its frame active.
  await action.click({ position: LINK_PADDING });
  await expect(drawnSelection(page, "a.firna-view")).toBeVisible();
  // Escape acts while focus is in the shell.
  await page.getByRole("tab", { name: "Inspect", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(drawnSelection(page, "div.example-action")).toBeVisible();

  // Welcome's page is as tall as its frame, so the wheel over the active
  // frame scrolls nothing there, and the canvas stays in place. The last
  // pan below shows that neither earlier wheel moved the canvas.
  const start = await sectionY(page);
  const area = (await page.locator(canvasFrame("mobile")).boundingBox())!;
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, 40);
  await page.keyboard.press("Escape");
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toolbar(page)).toBeVisible();
  await page.mouse.wheel(0, 50);

  // No component holds the Toolbar, so Escape clears the selection.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("img", { name: /selected, /u })).toHaveCount(0);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => sectionY(page)).toBe(start - 60);
});
