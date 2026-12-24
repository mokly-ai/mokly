/**
 * The Changes section while a destination's entry detail loads, on the copied
 * comparison output, under the shell delivery and CSS evidence contracts: the
 * heading and the compare modes come from the index, so they show at once and
 * stay. The comparison details, such as the changed component that affects
 * the screen, come from the detail, so their fold shows once it arrives.
 */

import { expect, type Page, type Route } from "@playwright/test";

import {
  DESKTOP_INSPECTOR,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { comparisonPaths, test } from "./comparison_test.js";
import { modeButton } from "./comparison_ui.js";
import { openNavRow } from "./nav_reveal.js";
import { openChanges } from "./panel_actions.js";

/** Only the destination's detail names the changed component. */
const LOADED = "Changed component: Card";
const DESTINATION = `/view/${comparisonPaths.changed}/`;

/**
 * Record whether the Changes section and its comparison details are in the
 * page after every DOM change on the destination route, so a section that
 * leaves and returns is seen.
 */
async function recordSections(page: Page): Promise<void> {
  await page.evaluate((destination) => {
    const seen: boolean[] = [];
    Object.assign(window, { changesSections: seen });
    new MutationObserver(() => {
      if (location.pathname !== destination) return;
      seen.push(
        document.querySelector(
          '[data-inspect-section="changes"] [data-workspace-evidence]',
        ) !== null,
      );
    }).observe(document, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }, DESTINATION);
}

function recordedSections(page: Page): Promise<boolean[]> {
  return page.evaluate(
    () => (window as unknown as { changesSections: boolean[] }).changesSections,
  );
}

test.describe("desktop copied navigation", () => {
  test.use({ viewport: DESKTOP_INSPECTOR });

  test("the Changes section stays while the screen's detail loads, and the changed component arrives with it", async ({
    page,
  }) => {
    const held: Route[] = [];
    let reads = 0;
    await page.route(
      `**/mokly-viewer/entries/${comparisonPaths.changed}.json`,
      (route) => {
        reads += 1;
        if (held.length) return route.continue();
        held.push(route);
      },
    );
    await page.goto(`/view/${comparisonPaths.component}/`);
    // The section shows on the origin.
    await openChangesEvidence(page);
    await recordSections(page);

    await openNavRow(page, comparisonPaths.changed);
    await expect(page).toHaveURL(new RegExp(`${DESTINATION}$`, "u"));
    await expect.poll(() => held.length).toBe(1);
    // It stays while the destination's detail is held, and offers the modes
    // without a fold that would open on nothing.
    await openChanges(page);
    await expect(modeButton(page, "Side by side")).toBeVisible();
    const fold = page.locator("details[data-changes-details]");
    await expect(fold).toBeHidden();

    await held[0]!.continue();
    const evidence = await openChangesEvidence(page);
    await expect(evidence.getByText(LOADED, { exact: true })).toBeVisible();
    expect(reads).toBe(1);
    const recorded = await recordedSections(page);
    expect(recorded.length).toBeGreaterThan(0);
    expect([...new Set(recorded)]).toEqual([true]);
  });
});
