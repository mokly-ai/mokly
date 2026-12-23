/**
 * An unreferenced source edit on the copied comparison output, under the CSS
 * evidence shell contract. The second commit of the fixture edits
 * `notes.txt`, which no entry references. A screen and a component whose
 * only stylesheet stays the same show no comparison details in All, and stay
 * out of Changes.
 */

import { expect } from "@playwright/test";

import { expectNoEvidence } from "./comparison_evidence_page.js";
import { comparisonPaths, test } from "./comparison_test.js";
import { awaitRoutedDetail, chooseFilter, navRow } from "./comparison_ui.js";

test("a real unreferenced source edit adds no screen or component evidence in All", async ({
  page,
}) => {
  const entries = [comparisonPaths.plainScreen, comparisonPaths.plainComponent];
  for (const entry of entries) {
    await page.goto(`/view/${entry}/`);
    await expect(page.locator('button[data-filter="all"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await awaitRoutedDetail(page, entry);
    await expectNoEvidence(page);
  }
  await chooseFilter(page, "changed");
  for (const entry of entries) await expect(navRow(page, entry)).toBeHidden();
});
