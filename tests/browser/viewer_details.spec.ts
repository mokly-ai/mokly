/**
 * Details in an embedded viewer over the copied comparison output, under the
 * CSS evidence shell contract. The host supplies a public index without
 * `base`. One journey checks this wiring at the desktop inspector size: a
 * variant set's full comparison details, then a screen without a comparison,
 * which the reader reaches by navigation and which has no Changes section.
 * Unit tests of `@mokly/ui` and of the viewer cover each kind of entry.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { configuredStylesheets as sheets } from "../helpers/comparison_evidence_groups.js";

import {
  DESKTOP_INSPECTOR,
  EXAMINED_LEAD,
  VARIANT_EXCLUDED_LEAD,
  VARIANT_TERMINAL,
  expectExcludedOnly,
  expectNoEvidence,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  comparisonViewerHost,
  type ComparisonViewerHost,
} from "./comparison_viewer_host.js";
import { inspectTitle } from "./inspect_head.js";
import { openNavRow } from "./nav_reveal.js";

let host: ComparisonViewerHost;
test.beforeAll(async () => {
  host = await comparisonViewerHost();
});
test.afterAll(async () => {
  await host?.close();
});

/**
 * Mount the viewer over an index without `base` and open the
 * comparison details of `entry`.
 */
async function embeddedChanges(page: Page, entry: string): Promise<Locator> {
  await page.goto(
    `${host.url}/viewer.html?adapter=same-origin&base=none&responsive=1&entry=${entry}`,
  );
  return openChangesEvidence(page);
}

test.describe("desktop embedded Details", () => {
  test.use({ viewport: DESKTOP_INSPECTOR });

  test("an embedded screen without a comparison, reached by navigation, shows no comparison details", async ({
    page,
  }) => {
    // The unchanged variant set's comparison details: its excluded stylesheet,
    // then its own status line.
    await expectExcludedOnly(
      await embeddedChanges(page, comparisonPaths.quietParent),
      [VARIANT_EXCLUDED_LEAD, EXAMINED_LEAD, VARIANT_TERMINAL],
      [sheets.theme],
    );
    await openNavRow(page, comparisonPaths.unchanged);
    await expect(inspectTitle(page.locator("#viewer"))).toHaveText(
      "Stable screen",
    );
    await expectNoEvidence(page, comparisonPaths.unchanged);
  });
});
