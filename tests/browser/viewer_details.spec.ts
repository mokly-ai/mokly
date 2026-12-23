/**
 * Details in an embedded viewer over the copied comparison output, under the
 * CSS evidence shell contract. The host supplies a public index without
 * `base`, so the Compared rail names the branch point alone. One journey
 * checks this wiring at the desktop inspector size: a variant set's full
 * Details in Changes, then a screen without Changes, which the reader reaches
 * by navigation and which shows no comparison details. Unit tests of `@mokly/ui` and of the
 * viewer cover the heading, the rail, and a named base for each kind of
 * entry.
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
import { awaitRoutedDetail } from "./comparison_ui.js";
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
 * Mount the viewer over an index without `base` and open the Changes tab of
 * `entry`, whose Compared rail names the branch point alone.
 */
async function embeddedChanges(page: Page, entry: string): Promise<Locator> {
  await page.goto(
    `${host.url}/viewer.html?adapter=same-origin&base=none&responsive=1&entry=${entry}`,
  );
  return openChangesEvidence(page, false);
}

test.describe("desktop embedded Details", () => {
  test.use({ viewport: DESKTOP_INSPECTOR });

  test("an embedded screen without Changes, reached by navigation, shows no comparison details", async ({
    page,
  }) => {
    // The unchanged variant set's Changes Details: its excluded stylesheet,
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
    await awaitRoutedDetail(page.locator("#viewer"), comparisonPaths.unchanged);
    await expectNoEvidence(page);
  });
});
