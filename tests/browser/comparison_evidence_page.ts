/**
 * Copy and actions shared by browser specs for comparison details.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { expectExcludedFiles } from "./comparison_evidence_cards.js";
import { awaitRoutedDetail } from "./comparison_ui.js";
import { browseTab, changesSection } from "./panel_parts.js";
import { openComparisonDetails, openPanelTab } from "./workspace_actions.js";

/** A branch-point sentence starts so; the comparison details hold none. */
const BRANCH_POINT = "Compared with the branch point";
export const FILES_LEAD = "Changes to these files may affect this screen:";
export const MATCHED_LEAD = "Changed styles that apply to this screen:";
export const OUTSIDE_LEAD =
  "These changed styles also apply outside the changed components on this screen:";
export const UNRESOLVED_LEAD =
  "This change can apply anywhere on the screen, so the screen stays in Changes:";
/** The sentence of an unresolved change without selectors. */
export const UNNAMED_LEAD =
  "This change can apply anywhere on the screen, so the screen stays in Changes.";
export const EXCLUDED_LEAD =
  "This stylesheet changed, but none of the changed styles apply to this screen.";
export const VARIANT_EXCLUDED_LEAD =
  "This stylesheet changed, but none of the changed styles apply to this variant.";
export const EXAMINED_LEAD = "Examined and excluded:";
export const SCREEN_TERMINAL = "No changes to this screen.";
/** The sentence that ends a screen's Details when only changed components affect it. */
export const SHARED_IMPACT =
  "Changed components that this screen uses affect its preview.";
export const COMPONENT_FILES_LEAD =
  "Changes to these files may affect this component:";
export const COMPONENT_LEAD = "Changed styles that apply to this component:";
export const VARIANT_LEAD = "Changed styles that apply to this variant:";
export const VARIANT_UNRESOLVED_LEAD =
  "This change can apply anywhere on the variant, so the variant stays in Changes:";
export const VARIANT_TERMINAL = "No changes to this variant.";
/** The same sentence for a component and its variants. */
export const VARIANT_SHARED_IMPACT =
  "Changed components that this variant uses affect its preview.";
/** Any kind's shared-component sentence, for checks that none shows. */
export const SHARED =
  /Changed components that this \w+ uses affect its preview\./u;
export const PAGE_FILES_LEAD = "Changes to these files may affect this page:";
export const PAGE_MATCHED_LEAD = "Changed styles that apply to this page:";
export const PAGE_OUTSIDE_LEAD =
  "These changed styles also apply outside the changed components on this page:";
export const PAGE_UNRESOLVED_LEAD =
  "This change can apply anywhere on the page, so the page stays in Changes:";

/** The window of the desktop inspector dock. */
export const DESKTOP_INSPECTOR = { width: 1440, height: 1000 } as const;

/** The desktop inspector dock and the mobile inspector sheet. */
export const INSPECTOR_VIEWPORTS = [
  ["desktop", DESKTOP_INSPECTOR],
  ["mobile", { width: 390, height: 844 }],
] as const;

/**
 * Show the comparison details that the data attribute `mark` names in the
 * Changes section, opening the compact layout's panel sheet and the fold, and
 * return them. They name no branch point.
 */
async function showDetails(page: Page, mark: string): Promise<Locator> {
  const fold = await openComparisonDetails(page);
  const evidence = page.locator(`[${mark}]`);
  await expect(fold.locator(`[${mark}]`)).toBeVisible();
  await expect(evidence).toHaveCount(1);
  await expect(evidence).not.toContainText(BRANCH_POINT);
  return evidence;
}

/**
 * Wait for the detail of the routed `entryPath`, and expect the entry to have
 * no Changes section and no comparison details in its Browse tab.
 */
export async function expectNoEvidence(
  page: Page,
  entryPath: string,
): Promise<void> {
  await awaitRoutedDetail(page, entryPath);
  await openPanelTab(page, "Browse");
  await expect(changesSection(page)).toHaveCount(0);
  await expect(
    page.locator("[data-workspace-evidence], [data-page-evidence]"),
  ).toHaveCount(0);
  await expect(browseTab(page)).not.toContainText("Comparison details");
}

/**
 * Show the comparison details of a screen or a component in its Changes
 * section and return them. An entry that the Changes filter does not list
 * gains its section only once its detail makes its comparison eligible, so
 * wait for `awaitRoutedDetail` before showing such an entry's details.
 */
export function openChangesEvidence(page: Page): Promise<Locator> {
  return showDetails(page, "data-workspace-evidence");
}

/**
 * Show the comparison details of a changed whole page in its Changes section,
 * and return them.
 */
export function openPageEvidence(page: Page): Promise<Locator> {
  return showDetails(page, "data-page-evidence");
}

/**
 * Excluded-only Details: `sentences` in order, one examined list that names
 * `files`, and no changed-files list.
 */
export async function expectExcludedOnly(
  evidence: Locator,
  sentences: readonly string[],
  files: readonly string[],
): Promise<void> {
  await expect(evidence.locator(":scope > p")).toHaveText([...sentences]);
  await expect(evidence.locator(":scope > ul")).toHaveCount(1);
  await expectExcludedFiles(evidence, files);
  await expect(evidence.locator(".mbk-evidence-files")).toHaveCount(0);
}

/** Status literals of the evidence format never reach the reader. */
export async function expectNoStatusWords(evidence: Locator): Promise<void> {
  for (const word of [/\bmatched\b/, /\bunresolved\b/, /\bentry\b/])
    await expect(evidence).not.toContainText(word);
  await expect(evidence).not.toContainText(/[0-9a-f]{64}/);
}
