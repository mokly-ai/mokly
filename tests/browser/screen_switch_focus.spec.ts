/**
 * Focus at a switch between two screens on the example Serve host. A press
 * on a link inside a frame's page moves focus into that frame. At the switch,
 * the shell moves focus to the main region, as at every route change, and
 * the picture of the old page that stays over the new page's element takes
 * no focus, also not from the keyboard.
 */

import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { openWelcome } from "./canvas_selection_actions.js";
import { hold } from "./page_clock.js";
import {
  expectShown,
  frameElement,
  isPicture,
} from "./screen_switch_actions.js";
import { canvasFrame } from "./workspace_actions.js";

const DETAILS_PAGE =
  "**/static/mokly-generated/example/screens/details/index.desktop.html";

test("at a switch from a link in a frame, focus goes to the main region, and the old page's picture takes no focus", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const frame = page.locator(canvasFrame("desktop"));
  const element = await frameElement(frame);
  const held = await hold(page, DETAILS_PAGE);

  await frame
    .contentFrame()
    .getByRole("link", { name: "Open the details screen", exact: true })
    .click();
  await expect.poll(() => held.length).toBeGreaterThan(0);
  expect(await isPicture(page, element)).toBe(true);
  await expect(page.locator("main")).toBeFocused();
  for (let press = 0; press < 6; press += 1) {
    await page.keyboard.press("Tab");
    expect(
      await element.evaluate(
        (picture) =>
          picture === document.activeElement ||
          picture.contentDocument?.hasFocus() === true,
      ),
    ).toBe(false);
  }

  for (const route of held.splice(0)) await route.continue();
  await page.unroute(DETAILS_PAGE);
  for (const route of held.splice(0)) await route.continue();
  await expectShown(frame, "Example catalogue details");
});
