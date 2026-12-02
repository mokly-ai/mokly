/**
 * Details read a screen's direct reasons and stylesheet facts from its entry
 * detail before any comparison loads (decision D1 of the shell delivery
 * contract). Current, a loaded comparison, and the Changes filter then show
 * the same facts once. Both cases run on the copied comparison output.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { configuredStylesheets as sheets } from "../helpers/comparison_evidence_groups.js";

import {
  FILES_LEAD,
  MATCHED_LEAD,
  OUTSIDE_LEAD,
  UNRESOLVED_LEAD,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { isCurrentPaneFetch } from "./comparison_frames.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  changesPaths,
  chooseFilter,
  comparisonIndex,
  modeButton,
  outcomeLines,
  showMode,
} from "./comparison_ui.js";

/** The reason sentence fixed by the workspace design contract. */
const MATERIAL = "Rendered content changed.";

test.use({ viewport: { width: 1440, height: 1000 } });

/** A snapshot document of a comparison generation. */
const SNAPSHOT = /\/diffs\/generations\/[^/]+\/snapshots\//u;

/** Count comparison document and snapshot resource requests. */
function comparisonRequests(page: Page): { count: number } {
  const seen = { count: 0 };
  page.on("request", (request) => {
    if (
      SNAPSHOT.test(new URL(request.url()).pathname) ||
      isCurrentPaneFetch(request)
    )
      seen.count++;
  });
  return seen;
}

/**
 * Every fact in Details: the section's own sentences, then each changed file
 * with its nested sentences and styles.
 */
function facts(evidence: Locator) {
  return evidence.evaluate((panel) => ({
    sentences: [...panel.querySelectorAll(":scope > p")].map(
      (sentence) => sentence.textContent?.trim() ?? "",
    ),
    files: [
      ...(panel.querySelector(".mbk-evidence-files")?.children ?? []),
    ].map((item) => [
      item.firstChild?.textContent?.trim() ?? "",
      [...item.querySelectorAll(":scope > p, :scope > ul code")].map(
        (part) => part.textContent?.trim() ?? "",
      ),
    ]),
  }));
}

test("Current, a loaded comparison and Changes show the same facts once", async ({
  page,
  request,
  baseURL,
}) => {
  const requests = comparisonRequests(page);
  await page.goto(`/view/${comparisonPaths.changed}/`);
  // The Changes tab holds the details, whose Compared rail names the branch
  // point in place of their sentence.
  const evidence = await openChangesEvidence(page);
  const expected = {
    sentences: [MATERIAL, FILES_LEAD, "Changed component: Card"],
    files: [
      [sheets.changed, [UNRESOLVED_LEAD, ":root"]],
      [sheets.theme, [OUTSIDE_LEAD, ".accent"]],
    ],
  };
  // The detail's reasons arrive before any comparison is requested.
  await expect.poll(() => facts(evidence)).toEqual(expected);
  expect(requests.count).toBe(0);

  // Side by side compares one frame, whose two versions stand side by side.
  await showMode(page, "Side by side", 2);
  await expect(outcomeLines(page)).toHaveText([
    "Desktop · Light · Screen changed",
    "Mobile · Light · Screen changed",
    "Desktop · Dark · Screen changed",
    "Mobile · Dark · Screen changed",
  ]);
  expect(requests.count).toBeGreaterThan(0);
  await expect.poll(() => facts(evidence)).toEqual(expected);
  for (const once of [MATERIAL, OUTSIDE_LEAD, "Comparison details"])
    await expect(evidence.getByText(once, { exact: true })).toHaveCount(1);

  await modeButton(page, "Current").click();
  await expect(modeButton(page, "Current")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => facts(evidence)).toEqual(expected);

  const included = changesPaths(await comparisonIndex(request, baseURL));
  await chooseFilter(page, "changed");
  await expect(
    page.locator('button[data-filter="changed"] .mbk-nav-filter-count'),
  ).toHaveText(String(included.length));
  await expect.poll(() => facts(evidence)).toEqual(expected);
});

test("classification evidence arrives first and survives the comparison", async ({
  page,
}) => {
  const requests = comparisonRequests(page);
  await page.goto(`/view/${comparisonPaths.mobileOnlyChange}/`);
  const evidence = await openChangesEvidence(page);
  const expected = {
    sentences: [FILES_LEAD],
    files: [[sheets.compact, [MATCHED_LEAD, ".auth"]]],
  };
  await expect.poll(() => facts(evidence)).toEqual(expected);
  await expect(evidence.locator("code.mbk-code")).toHaveText([".auth"]);
  expect(requests.count).toBe(0);

  const response = page.waitForResponse(
    (candidate) =>
      candidate.status() === 200 &&
      SNAPSHOT.test(new URL(candidate.url()).pathname),
  );
  await showMode(page, "Side by side", 2);
  await response;
  // Only the Mobile views use the changed style.
  await expect(outcomeLines(page)).toHaveText([
    "Desktop · Light · No changes to this screen",
    "Mobile · Light · Styles this screen uses changed",
    "Desktop · Dark · No changes to this screen",
    "Mobile · Dark · Styles this screen uses changed",
  ]);
  await expect(evidence.locator("code.mbk-code")).toHaveText([".auth"]);
  await expect(
    evidence.getByText("Comparison details", { exact: true }),
  ).toHaveCount(1);
  await expect(evidence).not.toContainText("Shared component changes");
  await expect.poll(() => facts(evidence)).toEqual(expected);
  await modeButton(page, "Current").click();
  await expect(evidence.locator("code.mbk-code")).toHaveText([".auth"]);
  await expect.poll(() => facts(evidence)).toEqual(expected);
});
