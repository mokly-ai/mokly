/**
 * The switch between a screen with changes and a screen without them, on
 * the copied comparison catalogue. The comparison wrapper stands around the
 * stage of every screen, so each frame keeps its `<iframe>` element between
 * the two, while the Changes tab shows. Back to the changed screen, its
 * compare modes work as before.
 */

import { expect } from "@playwright/test";

import { comparisonPaths, test } from "./comparison_test.js";
import { chooseMode, expectNoCompareModes, showMode } from "./comparison_ui.js";
import {
  frameElement,
  historyLength,
  sameElement,
  shownAddress,
} from "./screen_switch_actions.js";
import { canvasFrame } from "./workspace_actions.js";

test("a screen with changes and one without keep each frame's element between them, and the compare works again after Back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${comparisonPaths.changed}/`);
  const frame = page.locator(canvasFrame("desktop"));
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await chooseMode(page, "Current");
  const element = await frameElement(frame);
  const entries = await historyLength(page);

  await page
    .locator(`a[href="/view/${comparisonPaths.unchanged}/"]`)
    .first()
    .click();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect
    .poll(() => shownAddress(element))
    .toContain(`/${comparisonPaths.unchanged}/`);
  expect(await sameElement(frame, element)).toBe(true);
  await expectNoCompareModes(page);
  expect(await historyLength(page)).toBe(entries + 1);

  await page.goBack();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect
    .poll(() => shownAddress(element))
    .toContain(`/${comparisonPaths.changed}/`);
  expect(await sameElement(frame, element)).toBe(true);
  await showMode(page, "Overlay", 8);
});
