/**
 * The canvas's view keys under the canvas stage contract: Shift+2 zooms to
 * the selected instance or frame, centred on the stage, within the zoom
 * limits; and while Space is held over the canvas, a drag pans it also over
 * a frame, with the grab cursor, but not while the pointer is over a panel
 * or focus is in a text field or a frame.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  clickToolbar,
  openWelcome,
  toolbar,
} from "./canvas_selection_actions.js";
import { openSearch } from "./catalogue_search.js";
import { canvasFrame } from "./workspace_actions.js";

/** The stage's box: the canvas between the panels and above the zoom pill. */
async function stageBox(page: Page) {
  const box = await page
    .locator("[data-mokly-stage] .mbk-canvas-stage")
    .boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  expect(bounds).not.toBeNull();
  return bounds!;
}

/** The nominal size of a drawn selection, from its name, such as `… selected, 390 by 64`. */
async function nominalSize(selection: Locator) {
  const name = await selection.getAttribute("aria-label");
  const [, width, height] = /selected, (\d+) by (\d+)$/u.exec(name ?? "") ?? [];
  expect(width).toBeDefined();
  return { width: Number(width), height: Number(height) };
}

/**
 * Expect the selection to fill the stage less its 16px margins, centred,
 * at the largest zoom up to 400%: its rounded nominal size and the whole
 * pixels of the canvas keep each length within 2px.
 */
async function expectZoomedTo(page: Page, selection: Locator): Promise<void> {
  const stage = await stageBox(page);
  const size = await nominalSize(selection);
  const zoom = Math.min(
    4,
    (stage.width - 32) / size.width,
    (stage.height - 32) / size.height,
  );
  await expect
    .poll(async () =>
      Math.abs((await box(selection)).width - size.width * zoom),
    )
    .toBeLessThanOrEqual(2);
  const drawn = await box(selection);
  expect(Math.abs(drawn.height - size.height * zoom)).toBeLessThanOrEqual(2);
  const centre = {
    x: stage.x + stage.width / 2,
    y: stage.y + stage.height / 2,
  };
  expect(Math.abs(drawn.x + drawn.width / 2 - centre.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(drawn.y + drawn.height / 2 - centre.y)).toBeLessThanOrEqual(
    2,
  );
}

test("Shift+2 zooms to the selected instance and to a selected frame, centred on the stage", async ({
  page,
}) => {
  await openWelcome(page);
  await clickToolbar(page);
  await expect(toolbar(page)).toBeVisible();
  // The click left focus in the frame, whose page keeps its keys until it
  // forwards them; the shell's tab strip takes them.
  await page.getByRole("tab", { name: "Inspect", exact: true }).focus();
  const before = await box(toolbar(page));
  await page.keyboard.press("Shift+Digit2");
  await expectZoomedTo(page, toolbar(page));
  expect((await box(toolbar(page))).width).toBeGreaterThan(before.width);

  await page.goto("/view/example/components/action/");
  await page
    .getByRole("button", { name: "Disabled · Light", exact: true })
    .click();
  const frame = page.getByRole("img", {
    name: /^Disabled · Light selected, \d+ by \d+$/u,
  });
  await expect(frame).toBeVisible();
  await page.keyboard.press("Shift+Digit2");
  await expectZoomedTo(page, frame);
});

test("Space held over a frame lets a drag pan the canvas with the grab cursor, and leaves a panel, a text field and a frame their Space", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const section = page.locator("[data-mokly-stage] .mbk-canvas-section");
  const hand = page.locator("[data-mokly-stage] .mbk-canvas-hand");
  const desktop = await box(page.locator(canvasFrame("desktop", "light")));
  const over = {
    x: desktop.x + desktop.width / 2,
    y: desktop.y + desktop.height / 2,
  };

  const start = await box(section);
  await page.mouse.move(over.x, over.y);
  await page.keyboard.down("Space");
  await expect(hand).toBeVisible();
  await expect(hand).toHaveCSS("cursor", "grab");
  await page.mouse.down();
  await page.mouse.move(over.x + 40, over.y + 30, { steps: 5 });
  await expect(hand).toHaveCSS("cursor", "grabbing");
  await page.mouse.move(over.x, over.y, { steps: 5 });
  await page.mouse.move(over.x + 80, over.y + 60, { steps: 5 });
  await page.mouse.up();
  const panned = await box(section);
  expect(Math.round(panned.x - start.x)).toBe(80);
  expect(Math.round(panned.y - start.y)).toBe(60);
  await page.keyboard.up("Space");
  await expect(hand).toHaveCount(0);

  // Over a panel, Space holds no hand.
  const panel = await box(page.getByRole("navigation").first());
  await page.mouse.move(panel.x + panel.width / 2, panel.y + panel.height / 2);
  await page.keyboard.down("Space");
  await expect(hand).toHaveCount(0);
  await page.keyboard.up("Space");

  // A text field types its space.
  const search = await openSearch(page);
  await search.focus();
  await page.mouse.move(over.x, over.y);
  await page.keyboard.press("Space");
  await expect(search).toHaveValue(" ");
  await expect(hand).toHaveCount(0);
  await search.fill("");

  // A frame's page keeps its Space.
  await page
    .frameLocator(canvasFrame("desktop", "light"))
    .locator("body")
    .click({
      position: { x: 4, y: 4 },
    });
  await page.keyboard.down("Space");
  await expect(hand).toHaveCount(0);
  await page.keyboard.up("Space");
});
