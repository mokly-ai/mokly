/**
 * The key sheet and the Single-key shortcuts switch under the key sheet
 * contract: `?` opens the sheet as a modal dialog, its switch turns the
 * single-character keys off for the origin, Escape closes it and returns
 * focus, and a letter key then does nothing. The zoom level of the zoom pill
 * is a button that zooms to 100%, and its key tooltip stands above it.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { openWelcome } from "./canvas_selection_actions.js";

const selectedTab = (page: Page) => page.getByRole("tab", { selected: true });

test("? opens the key sheet, whose switch turns the letter keys off, and Escape returns focus", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const browse = page.getByRole("tab", { name: "Browse", exact: true });
  await browse.focus();
  await page.keyboard.press("Shift+Slash");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toBeVisible();
  const toggle = sheet.getByRole("switch", { name: "Single-key shortcuts" });
  await expect(toggle).toBeChecked();
  // While the sheet is open, only its own keys act.
  await page.keyboard.press("i");
  await expect(sheet).toBeVisible();
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(browse).toBeFocused();

  await page.keyboard.press("i");
  await expect(selectedTab(page)).toHaveText("Browse");
  // A key with Ctrl keeps acting: Ctrl+Shift+? opens the sheet again, and
  // its switch shows the choice.
  await page.keyboard.press("Control+Shift+Slash");
  await expect(sheet).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await page.keyboard.press("Escape");
  await expect(browse).toBeFocused();
  await page.keyboard.press("i");
  await expect(selectedTab(page)).toHaveText("Inspect");
});

test("the zoom level names the zoom, a click zooms to 100%, and its tooltip names the key", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  const pill = page.getByRole("group", { name: "Zoom" });
  const level = pill.getByRole("button", { name: /^Zoom to 100%, now / });
  await expect(level).toHaveAccessibleName(/^Zoom to 100%, now \d+%$/);
  await expect(level).toHaveAttribute("aria-keyshortcuts", "Shift+0");
  await expect(level).not.toHaveText("100%");

  await level.hover();
  const tip = page.locator(".mbk-key-tip");
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("Zoom to 100%");
  const tipBox = await tip.boundingBox();
  const levelBox = await level.boundingBox();
  expect(tipBox!.y + tipBox!.height).toBeLessThanOrEqual(levelBox!.y);

  await level.click();
  await expect(level).toHaveText("100%");
  await expect(level).toHaveAccessibleName("Zoom to 100%, now 100%");
});
