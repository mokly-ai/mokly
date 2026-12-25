/**
 * The switch between a screen with changes and a screen without them, on
 * the copied comparison catalogue. The comparison wrapper stands around the
 * stage of every screen, so each frame loads the new page in a new `<iframe>`
 * element behind a picture of the old page, as on a screen without changes,
 * while the Changes tab shows. Back to the changed screen, its compare modes
 * work as before.
 */

import { expect } from "@playwright/test";

import { comparisonPaths, test } from "./comparison_test.js";
import { chooseMode, expectNoCompareModes, showMode } from "./comparison_ui.js";
import { hold } from "./page_clock.js";
import {
  expectReplaced,
  frameElement,
  historyLength,
  isPicture,
  PICTURES,
  shownAddress,
} from "./screen_switch_actions.js";
import { canvasFrame } from "./workspace_actions.js";

test("a screen with changes and one without each load the new page behind a picture of the old one, and the compare works again after Back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/view/${comparisonPaths.changed}/`);
  const frame = page.locator(canvasFrame("desktop"));
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await chooseMode(page, "Current");
  const element = await frameElement(frame);
  const entries = await historyLength(page);
  const pattern = `**/${comparisonPaths.unchanged}/index.desktop.html`;
  const held = await hold(page, pattern);

  await page
    .locator(`a[href="/view/${comparisonPaths.unchanged}/"]`)
    .first()
    .click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  expect(await isPicture(page, element)).toBe(true);
  expect(await shownAddress(element)).toContain(`/${comparisonPaths.changed}/`);
  for (const route of held.splice(0)) await route.continue();
  await page.unroute(pattern);
  for (const route of held.splice(0)) await route.continue();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
  await expectReplaced(frame, element);
  const unchanged = await frameElement(frame);
  expect(await shownAddress(unchanged)).toContain(
    `/${comparisonPaths.unchanged}/`,
  );
  await expectNoCompareModes(page);
  expect(await historyLength(page)).toBe(entries + 1);

  await page.goBack();
  await expect(frame).toHaveAttribute("data-mokly-frame-state", "ready");
  await expect(page.locator(PICTURES)).toHaveCount(0);
  await expectReplaced(frame, unchanged);
  expect(await shownAddress(await frameElement(frame))).toContain(
    `/${comparisonPaths.changed}/`,
  );
  await showMode(page, "Overlay", 8);
});
