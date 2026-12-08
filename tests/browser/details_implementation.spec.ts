/**
 * A component whose own saved views stay the same, while a screen's use of it
 * renders differently, carries the `implementation` reason. Its Details name
 * that reason before any comparison is requested, at the desktop inspector
 * size, and its affected screen, which its Affected screens link opens in
 * Side by side, links back to it.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { configuredStylesheets as sheets } from "../helpers/comparison_evidence_groups.js";
import {
  addImplementationSources,
  implementationPaths as paths,
} from "../helpers/implementation_sources.js";

import { additionsCopyTest } from "./additions_copy_test.js";
import { expectExcludedFiles } from "./comparison_evidence_cards.js";
import {
  DESKTOP_INSPECTOR,
  EXAMINED_LEAD,
  VARIANT_EXCLUDED_LEAD,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { isCurrentPaneFetch } from "./comparison_frames.js";
import {
  awaitRoutedDetail,
  expectNoCompareModes,
  modeButton,
  outcomeLines,
} from "./comparison_ui.js";
import { openInspectFold, openPanelTab } from "./workspace_actions.js";

const test = additionsCopyTest(
  "browser-implementation",
  addImplementationSources,
);

/** The reason sentence fixed by the workspace design contract. */
const IMPLEMENTATION = "Rendered content changed where this component is used.";
/** The shared stylesheet changed too, but none of its changed styles apply. */
const EXCLUDED = [VARIANT_EXCLUDED_LEAD, EXAMINED_LEAD];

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

/** The sentences of the comparison details, in order. */
function sentences(evidence: Locator) {
  return evidence.evaluate((panel) =>
    [...panel.querySelectorAll(":scope > p")].map(
      (sentence) => sentence.textContent?.trim() ?? "",
    ),
  );
}

test("desktop: a component changed only where it is used says so before any comparison", async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP_INSPECTOR);
  const documents = comparisonDocuments(page);
  await page.goto(`/view/${paths.component}/`);
  await expect(page.locator("[data-workspace-status]")).toHaveText("Changed");
  // Its own saved views are unchanged, so it offers no comparison. Changes
  // lists it, so its Changes tab holds the details, whose Compared rail
  // names the branch point in place of their sentence.
  await awaitRoutedDetail(page, paths.component);
  await expectNoCompareModes(page);
  const evidence = await openChangesEvidence(page);
  await expect
    .poll(() => sentences(evidence))
    .toEqual([IMPLEMENTATION, ...EXCLUDED]);
  await expectExcludedFiles(evidence, [sheets.theme]);
  await expect(evidence).not.toContainText("Rendered content changed.");
  expect(documents).toEqual([]);

  const usage = await openInspectFold(page, "usage");
  const affected = usage.locator("[data-usage-section='affected'] a");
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
  // The band and its outcome lines stand in the Changes tab.
  await openPanelTab(page, "Changes");
  await expect(modeButton(page, "Side by side")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(outcomeLines(page)).toHaveText(consumerOutcomes(linked));
  await openChangesEvidence(page);
  await expect(
    evidence.getByRole("link", { name: "Chip", exact: true }),
  ).toHaveAttribute("href", `/view/${paths.component}/`);
  await expect(evidence).not.toContainText(IMPLEMENTATION);
  // Only the screen's comparison loads; Chip's Details needed none.
  expect(documents.length).toBeGreaterThan(0);
  for (const document of documents)
    expect(document).toMatch(
      new RegExp(
        `^/(?:mokly-viewer/diffs/generations/[^/]+/snapshots/before|static)/mokly-generated/${paths.consumer}/`,
      ),
    );
});
