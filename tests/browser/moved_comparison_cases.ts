/** Moved comparisons, run against one host. */

import { expect, type Page } from "@playwright/test";

import { movedFixturePaths as moves } from "../helpers/moved_fixture_sources.js";

import type { test as baseTest } from "./browser_test.js";
import { chooseMode, comparisonFrames, modeButton } from "./comparison_ui.js";
import { INVOICE, PREVIOUS, type MovedHost } from "./moved_rows.js";
import { loadComparison } from "./serve_comparison_ui.js";
import {
  canvasFrame,
  openPanelTab,
  revealInPanel,
} from "./workspace_actions.js";

/** The comparison panes for one side, named by the document path they show. */
function panes(
  page: Page,
  prefix: "snapshots/before" | "snapshots/after" | "static",
  path: string,
) {
  return page.locator(
    `iframe[data-mokly-comparison-frame][data-mokly-preview-source*="/${prefix}/mokly-generated/${path}/"]`,
  );
}

async function expectBothSides(
  page: Page,
  host: MovedHost,
  [previous, path]: readonly [string, string],
  [before, after]: readonly [RegExp, RegExp],
): Promise<void> {
  const beforePane = panes(page, "snapshots/before", previous).first();
  const afterPrefix =
    host.comparisons === "on demand" ? "snapshots/after" : "static";
  const afterPane = panes(page, afterPrefix, path).first();
  await expect(beforePane).toBeAttached();
  await expect(afterPane).toBeAttached();
  await expect(panes(page, "snapshots/before", path)).toHaveCount(0);
  await expect(beforePane).toHaveAttribute("srcdoc", before);
  await expect(afterPane).toHaveAttribute("srcdoc", after);
}

/**
 * Choose Side by side. Serve captures the comparison on demand; a copy reads
 * its published generation.
 */
async function sideBySide(page: Page, host: MovedHost): Promise<void> {
  if (host.comparisons === "on demand")
    return loadComparison(page, "Side by side");
  await chooseMode(page, "Side by side");
}

/**
 * Register the moved screen comparison on `host`, which `test` serves. Serve
 * runs this case alone: it captures the comparison at the previous path on
 * demand.
 */
export function registerMovedScreenComparison(
  test: typeof baseTest,
  host: MovedHost,
): void {
  test("a moved screen compares with the version at its previous path in every mode", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await host.open(page, INVOICE);
    await expect(page.locator("[data-workspace-status]")).toHaveText("Changed");
    await openPanelTab(page, "Changes");
    await expect(modeButton(page, "Current")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(comparisonFrames(page)).toHaveCount(0);
    await expect(
      page.frameLocator(canvasFrame("mobile")).locator("p"),
    ).toHaveText("Due on 14 March");
    const sides = [
      [`${PREVIOUS}/invoice`, INVOICE],
      [/Due in 14 days/u, /Due on 14 March/u],
    ] as const;
    await sideBySide(page, host);
    await expectBothSides(page, host, ...sides);
    for (const mode of ["Overlay", "Difference"] as const) {
      await chooseMode(page, mode);
      await expectBothSides(page, host, ...sides);
    }
    await chooseMode(page, "Current");
    await expect(comparisonFrames(page)).toHaveCount(0);
    // The comparison details stand in the Changes tab.
    const evidence = page.locator("[data-workspace-evidence]");
    await revealInPanel(page, evidence);
    await expect(evidence).toContainText(
      `The previous version is at ${PREVIOUS}/invoice, where it was before the move.`,
    );
  });
}

/**
 * Register the moved screen and moved component variant comparisons on
 * `host`, which `test` serves.
 */
export function registerMovedComparisonCases(
  test: typeof baseTest,
  host: MovedHost,
): void {
  registerMovedScreenComparison(test, host);

  test("a moved component variant compares with its version at the previous path", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await host.open(page, moves.nestedMovedVariant);
    await sideBySide(page, host);
    await expectBothSides(
      page,
      host,
      [`${PREVIOUS}/action/iconic`, moves.nestedMovedVariant],
      [/>arrow</u, />chevron</u],
    );
  });
}
