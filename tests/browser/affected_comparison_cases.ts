/**
 * User decision 82 B on each host: a screen or component that only changed
 * components affect offers its comparison while it stays out of Changes and
 * shows Unmodified, an Affected screens link opens that comparison in
 * Browse, and an ordinary unmodified entry still offers none. In the
 * copied comparison output, Consumer screen and Toolbar use Card, whose
 * shared stylesheet changes; Stable screen and Plain use no changed
 * component. The compare modes and the comparison details stand in the
 * Changes section of the Browse tab, and the canvas compares while that tab is
 * selected.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { comparisonPaths } from "../helpers/comparison_catalogue.js";

import type { test as baseTest } from "./browser_test.js";
import {
  chooseFilter,
  comparisonFrames,
  modeButton,
  navRow,
  outcomeLines,
} from "./comparison_ui.js";
import { openChanges, openPanelTab, openUsage } from "./panel_actions.js";
import { changesSection, usageRow, usageSection } from "./panel_parts.js";
import { awaitSelectedComparison } from "./serve_comparison_ui.js";

/** Where the catalogue comes from: Serve, or a static build. */
export type ComparisonHost = "serve" | "static";

/** The outcome line of each of Consumer screen's frames, in the canvas's order. */
const SCREEN_LINES = [
  "Desktop · Light · Components this screen uses changed",
  "Mobile · Light · Components this screen uses changed",
  "Desktop · Dark · Components this screen uses changed",
  "Mobile · Dark · Components this screen uses changed",
];

/** The outcome lines of Consumer screen's Mobile frames, which a link to its Mobile view shows. */
const MOBILE_SCREEN_LINES = [
  "Mobile · Light · Components this screen uses changed",
  "Mobile · Dark · Components this screen uses changed",
];

/** The outcome line of each frame of Toolbar's one row. */
const VARIANT_LINES = [
  "Toolbar · Light · Components this variant uses changed",
  "Toolbar · Dark · Components this variant uses changed",
];

/** Run an action that starts a comparison; Serve captures it on demand. */
async function comparing(
  page: Page,
  host: ComparisonHost,
  action: () => Promise<void>,
): Promise<void> {
  if (host === "serve") await awaitSelectedComparison(page, action);
  else await action();
}

/**
 * Wait until the shell shows `path` and has applied its entry detail: the
 * Path row names the routed entry in the render that starts the
 * detail load, and the stage and the Used by section show that load until it
 * settles. The detail can still make an affected-only entry eligible, so a
 * check that an entry offers no comparison waits for this first.
 */
async function awaitRoutedEntry(page: Page, path: string): Promise<void> {
  await expect(page.locator("[data-inspect-path] code")).toHaveText(path);
  await expect(
    page.locator('[data-mokly-stage][aria-busy="true"]'),
  ).toHaveCount(0);
  await expect(usageSection(page).locator('p[role="status"]')).toHaveCount(0);
}

/** The compare modes. */
function compareModes(page: Page): Locator {
  return page.getByRole("group", { name: "Comparison mode" });
}

/** An Unmodified entry whose Changes section offers the compare modes. */
async function expectModesOffered(page: Page, path: string): Promise<void> {
  await awaitRoutedEntry(page, path);
  await expect(page.locator("[data-workspace-status]")).toHaveText(
    "Unmodified",
  );
  await openChanges(page);
  await expect(compareModes(page)).toBeVisible();
}

/**
 * An Unmodified entry without a comparison: its Browse tab has no Changes
 * section, and so no Comparison mode group.
 */
async function expectNoModes(page: Page, path: string): Promise<void> {
  await awaitRoutedEntry(page, path);
  await expect(page.locator("[data-workspace-status]")).toHaveText(
    "Unmodified",
  );
  // The routed detail has settled, so the panel's sections are final.
  await openPanelTab(page, "Browse");
  await expect(changesSection(page)).toHaveCount(0);
  await expect(compareModes(page)).toHaveCount(0);
}

/**
 * Side by side: the outcome line of every compared frame in the
 * comparison details, and the two versions of the one frame that it compares.
 */
async function expectSideBySide(
  page: Page,
  lines: readonly string[],
): Promise<void> {
  await expect(modeButton(page, "Side by side")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(outcomeLines(page)).toHaveText(lines);
  await expect(comparisonFrames(page)).toHaveCount(2);
}

/** Register the affected-only comparison journeys for one host. */
export function registerAffectedComparisons(
  test: typeof baseTest,
  host: ComparisonHost,
) {
  test("an affected-only screen and component offer their comparison, and an ordinary unmodified entry offers none", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const [path, lines] of [
      [comparisonPaths.consumer, SCREEN_LINES],
      [comparisonPaths.consumingComponent, VARIANT_LINES],
    ] as const) {
      await page.goto(`/view/${path}/`);
      await expectModesOffered(page, path);
      await comparing(page, host, () =>
        modeButton(page, "Side by side").click(),
      );
      await expectSideBySide(page, lines);
      // The comparison keeps the entry Unmodified and out of Changes.
      await expect(page.locator("[data-workspace-status]")).toHaveText(
        "Unmodified",
      );
      await chooseFilter(page, "changed");
      await expect(navRow(page, path)).toBeHidden();
      await expect(navRow(page, comparisonPaths.component)).toBeVisible();
    }
    for (const path of [
      comparisonPaths.unchanged,
      comparisonPaths.plainComponent,
    ]) {
      await page.goto(`/view/${path}/`);
      await expectNoModes(page, path);
    }
  });

  test("an Affected screens link opens the consumer's comparison", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/view/${comparisonPaths.component}/`);
    const usage = await openUsage(page);
    const link = usageRow(
      usage.locator('[data-inspect-section="affected"]'),
      "Consumer screen",
    );
    await expect(link).toHaveAttribute("href", /[?&]comparison=side(?:&|$)/u);
    await comparing(page, host, () => link.click());
    await expect(page).toHaveURL(
      new RegExp(`/view/${comparisonPaths.consumer}/\\?`, "u"),
    );
    // The shell honours the link's comparison intent: before any click on a
    // tab, Browse is selected, Side by side is shown, and the canvas
    // compares the two versions of one frame.
    await expect(
      page.getByRole("tab", { name: "Browse", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(modeButton(page, "Side by side")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(comparisonFrames(page)).toHaveCount(2);
    await expectModesOffered(page, comparisonPaths.consumer);
    // The link names its usage's Mobile view, so the canvas shows the Mobile
    // column, and each of its frames has its outcome line.
    await expectSideBySide(page, MOBILE_SCREEN_LINES);
    await chooseFilter(page, "changed");
    await expect(navRow(page, comparisonPaths.consumer)).toBeHidden();
  });
}
