/**
 * A component whose own saved views stay the same, while a screen's use of it
 * renders differently, has nothing of its own to compare, so it has no
 * Changes section, at the desktop inspector size. Its affected screen, which its Affected screens link opens in
 * Side by side, links back to it.
 */

import { expect, type Page } from "@playwright/test";

import {
  addImplementationSources,
  implementationPaths as paths,
} from "../helpers/implementation_sources.js";

import { additionsCopyTest } from "./additions_copy_test.js";
import { changeStepper } from "./changes_section_ui.js";
import {
  DESKTOP_INSPECTOR,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { isCurrentPaneFetch } from "./comparison_frames.js";
import {
  awaitRoutedDetail,
  expectNoCompareModes,
  modeButton,
  outcomeLines,
} from "./comparison_ui.js";
import { openChanges, openUsage } from "./workspace_actions.js";

const test = additionsCopyTest(
  "browser-implementation",
  addImplementationSources,
);

/** The reason sentence fixed by the workspace design contract. */
const IMPLEMENTATION = "Rendered content changed where this component is used.";

/** The comparison documents that the page requests from its start. */
function comparisonDocuments(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      /\/diffs\/generations\/[^/]+\/snapshots\/.+\.html$/u.test(path) ||
      isCurrentPaneFetch(request)
    )
      seen.push(path);
  });
  return seen;
}

/** The outcome that each view of the consuming screen shows. */
const COMPONENTS_CHANGED = "Components this screen uses changed";

/**
 * The consuming screen's outcome lines in Side by side, for the viewport that
 * the Affected link names: the wide canvas compares that viewport's column,
 * Light above Dark (decision 20 = A).
 */
function consumerOutcomes(linked: string | null): string[] {
  const column = linked === "mobile" ? "Mobile" : "Desktop";
  return ["Light", "Dark"].map(
    (scheme) => `${column} · ${scheme} · ${COMPONENTS_CHANGED}`,
  );
}

test("desktop: a component changed only where it is used has no Changes section, and its affected screen compares", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP_INSPECTOR);
  const documents = comparisonDocuments(page);
  await page.goto(`/view/${paths.component}/`);
  await expect(page.locator("[data-workspace-status]")).toHaveText("Changed");
  // Its own saved views are unchanged, so it offers no comparison.
  await awaitRoutedDetail(page, paths.component);
  await expectNoCompareModes(page);
  await expect(changeStepper(page)).toBeVisible();
  expect(documents).toEqual([]);

  const usage = await openUsage(page);
  const affected = usage.locator("[data-inspect-section='affected'] a");
  // The link opens the instance's own view of the consuming screen in its
  // comparison, which the screen offers while it stays Unmodified.
  await expect(affected.first()).toHaveAttribute(
    "href",
    new RegExp(`^/view/${paths.consumer}/\\?viewport=.*&comparison=side$`),
  );
  const linked = new URL(
    (await affected.first().getAttribute("href"))!,
    page.url(),
  ).searchParams.get("viewport");
  await affected.first().click();
  await expect(page).toHaveURL(new RegExp(`/view/${paths.consumer}/`));
  await expect(page.locator("[data-workspace-status]")).toHaveText(
    "Unmodified",
  );
  // The band and its outcome lines stand in the Changes section.
  await openChanges(page);
  await expect(modeButton(page, "Side by side")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(outcomeLines(page)).toHaveText(consumerOutcomes(linked));
  const evidence = await openChangesEvidence(page);
  await expect(
    evidence.getByRole("link", { name: "Chip", exact: true }),
  ).toHaveAttribute("href", `/view/${paths.component}/`);
  await expect(evidence).not.toContainText(IMPLEMENTATION);
  // Only the screen's comparison loads; Chip's page needed none.
  expect(documents.length).toBeGreaterThan(0);
  for (const document of documents)
    expect(document).toMatch(
      new RegExp(
        `^/(?:mokly-viewer/diffs/generations/[^/]+/snapshots/before|static)/mokly-generated/${paths.consumer}/`,
      ),
    );
});
