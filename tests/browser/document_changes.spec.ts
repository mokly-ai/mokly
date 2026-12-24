/**
 * Folder indexes on the copied comparison output, under the folder contract.
 * In Changes, a folder whose own screen is unmodified stays a folder: its own
 * page's row is hidden, and the folder shows its changed member.
 */

import { expect } from "@playwright/test";

import { comparisonPaths, test } from "./comparison_test.js";
import { changedDot, chooseFilter, navRow } from "./comparison_ui.js";

test("an unmodified own page of a folder leaves Changes, and its changed member opens itself", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.folderQuiet}/`);
  await chooseFilter(page, "changed");
  await expect(navRow(page, comparisonPaths.folderIndex)).toBeHidden();
  const changed = navRow(page, comparisonPaths.folderChanged);
  await expect(changed).toBeVisible();
  expect(
    (await changedDot(page, comparisonPaths.folderChanged)).content,
  ).not.toBe("none");
  await expect(navRow(page, comparisonPaths.folderQuiet)).toBeHidden();

  await changed.click();

  // A click under Changes keeps the viewport, so the address names none.
  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.folderChanged}/$`, "u"),
  );
  await expect(changed).toHaveAttribute("aria-current", "page");
  await expect(page.locator('button[data-filter="changed"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
