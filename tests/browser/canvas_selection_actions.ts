/**
 * Shared steps of the canvas selection specs on the example's Welcome screen:
 * its Toolbar's drawing, Inspect's Selection section, and the open screen in
 * Inspect, where a click on a frame selects.
 */

import { expect, type Page } from "@playwright/test";

import { canvasFrame, openPanelTab } from "./workspace_actions.js";

export const WELCOME = "/view/example/screens/welcome/";

/** The canvas's drawing of the selected Toolbar, by its accessible name. */
export const toolbar = (page: Page) =>
  page.getByRole("img", { name: /^Toolbar selected, \d+ by \d+$/u });

/** Inspect's Selection section. */
export const selection = (page: Page) =>
  page.locator('[data-inspect-section="selection"]');

/**
 * Open Welcome on the wide canvas, with each frame's document ready, and
 * select Inspect, where a click on a frame selects.
 */
export async function openWelcome(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WELCOME);
  await expect(
    page.locator(
      'iframe[data-workspace-frame][data-mokly-frame-state="ready"]',
    ),
  ).toHaveCount(4);
  await openPanelTab(page, "Inspect");
}

/** Click the Toolbar's title in a frame, which selects the Toolbar. */
export async function clickToolbar(
  page: Page,
  frame = canvasFrame("mobile"),
): Promise<void> {
  await page.frameLocator(frame).getByText("Workspace actions").click();
}
