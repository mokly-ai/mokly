/**
 * Folder indexes and related documents on the copied comparison output,
 * under the folder and document contracts. In Changes, a folder whose own
 * screen is unmodified stays a folder: its own page's row is hidden, and the
 * folder shows its changed member. A related document in Inspect's head opens
 * its entry, labelled with its title.
 */

import { expect } from "@playwright/test";

import { comparisonPaths, test } from "./comparison_test.js";
import { changedDot, chooseFilter, navRow } from "./comparison_ui.js";
import { inspectHead } from "./inspect_head.js";
import { mainHeading } from "./main_heading.js";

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

  // The landing's address names the first changed view's Mobile viewport.
  await expect(page).toHaveURL(
    new RegExp(
      `/view/${comparisonPaths.folderChanged}/\\?viewport=mobile$`,
      "u",
    ),
  );
  await expect(changed).toHaveAttribute("aria-current", "page");
  await expect(page.locator('button[data-filter="changed"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("a related document opens its entry, labelled with its title", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/view/${comparisonPaths.folderIndex}/`);
  // Inspect's head lists the entry's related documents.
  const related = inspectHead(page).getByRole("link", {
    name: "Payment terms",
    exact: true,
  });
  await expect(related).toHaveAttribute(
    "href",
    `/view/${comparisonPaths.currentDocument}/`,
  );
  await related.click();
  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.currentDocument}/$`, "u"),
  );
  await expect(mainHeading(page, "Payment terms")).toBeVisible();
  await expect(navRow(page, comparisonPaths.currentDocument)).toHaveAttribute(
    "aria-current",
    "page",
  );
});
