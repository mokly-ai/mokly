/**
 * An unreferenced source edit on the copied comparison output, under the CSS
 * evidence shell contract. The second commit of the fixture edits
 * `notes.txt`, which no entry references. A screen and a component whose
 * only stylesheet stays the same list no changed file in All, end with their
 * own status line, and stay out of Changes.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import {
  BASE,
  COMPONENT_FILES_LEAD,
  FILES_LEAD,
  SCREEN_TERMINAL,
  VARIANT_TERMINAL,
  openEvidence,
} from "./comparison_evidence_page.js";
import { comparisonPaths, test } from "./comparison_test.js";
import { chooseFilter, navRow } from "./comparison_ui.js";

const FILE_LISTS = ".mbk-evidence-files, .mbk-evidence-excluded";

/** Open an entry in All and return its comparison details. */
async function detailsInAll(page: Page, entry: string): Promise<Locator> {
  await page.goto(`/view/${entry}/`);
  await expect(page.locator('button[data-filter="all"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  return openEvidence(page);
}

test("changed source paths alone add no screen evidence in All", async ({
  page,
}) => {
  const evidence = await detailsInAll(page, comparisonPaths.plainScreen);
  await expect(evidence.locator("p")).toHaveText([BASE, SCREEN_TERMINAL]);
  await expect(evidence.getByText(FILES_LEAD, { exact: true })).toHaveCount(0);
  await expect(evidence.getByRole("listitem")).toHaveCount(0);
  await expect(evidence.locator(FILE_LISTS)).toHaveCount(0);
});

test("a real unreferenced source edit adds no screen or component evidence in All", async ({
  page,
}) => {
  const screen = await detailsInAll(page, comparisonPaths.plainScreen);
  await expect(screen.getByRole("listitem")).toHaveCount(0);
  await expect(screen.locator(FILE_LISTS)).toHaveCount(0);
  const component = await detailsInAll(page, comparisonPaths.plainComponent);
  await expect(component.locator("p")).toHaveText([BASE, VARIANT_TERMINAL]);
  await expect(
    component.getByText(COMPONENT_FILES_LEAD, { exact: true }),
  ).toHaveCount(0);
  await expect(component.getByRole("listitem")).toHaveCount(0);
  await expect(component.locator(FILE_LISTS)).toHaveCount(0);
  await chooseFilter(page, "changed");
  for (const entry of [
    comparisonPaths.plainScreen,
    comparisonPaths.plainComponent,
  ])
    await expect(navRow(page, entry)).toBeHidden();
});
