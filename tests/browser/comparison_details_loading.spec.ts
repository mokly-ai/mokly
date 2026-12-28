/**
 * The Changes section while a destination's entry detail loads, on the copied
 * comparison output, under the shell delivery and CSS evidence contracts: the
 * heading and the compare modes come from the index, so they show at once and
 * stay. The comparison details, such as the changed component that affects
 * the screen, come from the detail, so their fold shows once it arrives.
 */

import { expect, type Page, type Route } from "@playwright/test";

import { changeStep } from "./changes_section_ui.js";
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
 * Record after every DOM change, from the first one that shows the
 * destination's own head, whether that head stands with visible compare
 * modes, so a panel or controls that leave and return are seen.
 */
async function recordShownModes(page: Page): Promise<void> {
  await page.evaluate((title) => {
    const seen: boolean[] = [];
    Object.assign(window, { shownModes: seen });
    new MutationObserver(() => {
      const head = document.querySelector('[data-inspect-section="details"]');
      const arrived = head?.querySelector("h2")?.textContent === title;
      if (!arrived && !seen.length) return;
      const modes = document.querySelector(
        '[data-inspect-section="changes"] [aria-label="Comparison mode"]',
      );
      seen.push(
        arrived &&
          (modes?.checkVisibility({ visibilityProperty: true }) ?? false),
      );
    }).observe(document, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
  }, "Changed screen");
}

function shownModes(page: Page): Promise<boolean[]> {
  return page.evaluate(
    () => (window as unknown as { shownModes: boolean[] }).shownModes,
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
    await recordShownModes(page);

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
    const recorded = await shownModes(page);
    expect(recorded.length).toBeGreaterThan(0);
    expect([...new Set(recorded)]).toEqual([true]);
  });

  test("a changed saved variant has no comparison details while its detail loads, nor after it failed", async ({
    allowBrowserError,
    page,
  }) => {
    allowBrowserError({
      kind: "console",
      message: /^Failed to load resource: net::ERR_FAILED$/u,
    });
    await page.goto(`/view/${comparisonPaths.changed}/`);
    // The origin's detail arrived, so the catalogue shows and no read is open.
    await openChangesEvidence(page);
    const held: Route[] = [];
    let failing = false;
    await page.route("**/mokly-viewer/entries/**", (route) => {
      if (failing) return route.abort();
      held.push(route);
    });

    // The index names the variant, but only its detail gives a fact.
    await openNavRow(page, comparisonPaths.component);
    await changeStep(page, "Next change").click();
    await expect(page).toHaveURL(
      new RegExp(`/view/${comparisonPaths.changedVariant}/$`, "u"),
    );
    await expect.poll(() => held.length).toBeGreaterThan(0);
    await openChanges(page);
    await expect(modeButton(page, "Side by side")).toBeVisible();
    const fold = page.locator("details[data-changes-details]");
    await expect(fold).toBeHidden();

    failing = true;
    for (const route of held) await route.abort();
    await expect(
      page.getByText("This component could not be shown"),
    ).toBeVisible();
    await expect(modeButton(page, "Side by side")).toBeVisible();
    await expect(fold).toBeHidden();
  });
});
