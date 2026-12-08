/**
 * Shared steps of the canvas selection specs on the example's Welcome screen:
 * its Toolbar's drawing, a selection's drawing by its name, Inspect's
 * Selection section and its rows, the open screen in Inspect, where a click
 * on a frame selects, and the Toolbar's primary Action, whose link a second
 * click selects.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { canvasFrame, openPanelTab } from "./workspace_actions.js";

export const WELCOME = "/view/example/screens/welcome/";

/** The canvas's drawing of the selected Toolbar, by its accessible name. */
export const toolbar = (page: Page) =>
  page.getByRole("img", { name: /^Toolbar selected, \d+ by \d+$/u });

/**
 * The canvas's drawing of a selection, by its accessible name: an
 * instance's component, such as `Action`, or an element's tag and first
 * class, such as `a.firna-view`, with any size.
 */
export function drawnSelection(scope: Page | Locator, name: string): Locator {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return scope.getByRole("img", {
    name: new RegExp(`^${escaped} selected, \\d+ by \\d+$`, "u"),
  });
}

/** Inspect's Selection section. */
export const selection = (scope: Page | Locator) =>
  scope.locator('[data-inspect-section="selection"]');

/**
 * The value of a row of the Selection section, by the row's data mark, such
 * as `data-element-tag` for an element's tag.
 */
export const selectionValue = (scope: Page | Locator, mark: string) =>
  selection(scope).locator(`[${mark}]`).getByRole("definition");

/**
 * Expect Inspect to have the element details of the frame that it lists:
 * the frame that holds the selection, else the first frame that the canvas
 * draws. Until that frame's runtime check passes, Selection says that the
 * details load, and a click there selects no element. The frame must have
 * its mount, so that the line describes it.
 */
export async function expectElementDetails(
  scope: Page | Locator,
): Promise<void> {
  await expect(selection(scope)).not.toContainText("Loading element details…");
}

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

/**
 * Click the Toolbar's title in a frame, which selects the Toolbar while the
 * Toolbar is not selected: a click inside the selected Toolbar selects the
 * element under the pointer.
 */
export async function clickToolbar(
  page: Page,
  frame = canvasFrame("mobile"),
): Promise<void> {
  await page.frameLocator(frame).getByText("Workspace actions").click();
}

/**
 * The link of the Toolbar's primary Action, `Browse details`, in a frame.
 * The Action renders the link inside its own `div`, and a label inside the
 * link holds the text.
 */
export const primaryAction = (page: Page, frame = canvasFrame("mobile")) =>
  page.frameLocator(frame).getByRole("link", { name: "Browse details" });

/**
 * A point of the primary Action's link in its left padding, 4px from its
 * corner on screen, where the link itself and not its label lies under the
 * pointer: the padding is 16px wide in the frame, so the point stays in it
 * at each zoom from 25%.
 */
export const LINK_PADDING = { x: 4, y: 4 } as const;
