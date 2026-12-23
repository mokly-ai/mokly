/**
 * Component and screen stylesheet Details on the copied comparison output,
 * under the CSS evidence presentation contract. A
 * consuming component shows its consumed component's styles in Current
 * before any comparison. A changed component keeps its own sentence beside
 * its saved view's sentence under one file. A screen with an outside match
 * keeps its own evidence sentences, and an excluded-only screen shows none.
 */

import { expect } from "@playwright/test";

import { configuredStylesheets as sheets } from "../helpers/comparison_evidence_groups.js";

import {
  evidenceSpacing,
  expectEvidenceFiles,
  openStylesheetCards,
  type EvidenceFile,
} from "./comparison_evidence_cards.js";
import {
  COMPONENT_FILES_LEAD,
  COMPONENT_LEAD,
  DESKTOP_INSPECTOR,
  FILES_LEAD,
  OUTSIDE_LEAD,
  VARIANT_UNRESOLVED_LEAD,
  UNRESOLVED_LEAD,
  VARIANT_SHARED_IMPACT,
  VARIANT_TERMINAL,
  expectNoEvidence,
  openChangesEvidence,
} from "./comparison_evidence_page.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  awaitRoutedDetail,
  chooseFilter,
  comparisonFrames,
  expectNoCompareModes,
  navRow,
  outcomeLines,
} from "./comparison_ui.js";
import { viewportFrame } from "./workspace_actions.js";

const CARD_FILES: EvidenceFile[] = [
  [
    sheets.card,
    [
      [COMPONENT_LEAD, [".accent"]],
      [VARIANT_UNRESOLVED_LEAD, [":root"]],
    ],
  ],
  [sheets.theme, [[COMPONENT_LEAD, [".accent"]]]],
];

test.describe("desktop component and screen evidence", () => {
  test.use({ viewport: DESKTOP_INSPECTOR });

  test("a consuming component shows its styles in Current before any comparison", async ({
    page,
  }) => {
    await page.goto(`/view/${comparisonPaths.consumingComponent}/`);
    await expect(page.locator("[data-workspace-status]")).toHaveText(
      "Unmodified",
    );
    // Its detail makes the comparison eligible, which adds the Changes tab
    // that then holds the comparison details.
    await awaitRoutedDetail(page, comparisonPaths.consumingComponent);
    const evidence = await openChangesEvidence(page);
    await expect(
      evidence.getByText(COMPONENT_FILES_LEAD, { exact: true }),
    ).toBeVisible();
    await openStylesheetCards(evidence, 1);
    await expectEvidenceFiles(evidence, [
      [sheets.theme, [[COMPONENT_LEAD, [".accent"]]]],
    ]);
    expect((await evidenceSpacing(evidence)).afterList).toBe("14px");
    await expect(
      evidence.getByRole("link", { name: "Card", exact: true }),
    ).toHaveAttribute("href", `/view/${comparisonPaths.component}/`);
    // Its own views stay unmodified, but Card changes the shared preview.
    // The shared-component sentence replaces the no-changes line.
    await expect(evidence.locator("p").last()).toHaveText(
      VARIANT_SHARED_IMPACT,
    );
    await expect(evidence).not.toContainText(VARIANT_TERMINAL);
    // Current loads no comparison, so no frame compares.
    await expect(outcomeLines(page)).toHaveCount(0);
    await expect(comparisonFrames(page)).toHaveCount(0);
  });

  test("the changed component keeps its own sentence beside its saved view's", async ({
    page,
  }) => {
    for (const route of [
      comparisonPaths.changedVariant,
      comparisonPaths.component,
    ]) {
      await page.goto(`/view/${route}/`);
      const evidence = await openChangesEvidence(page);
      await expect(
        evidence.getByText(COMPONENT_FILES_LEAD, { exact: true }),
      ).toBeVisible();
      await openStylesheetCards(evidence, 2);
      await expectEvidenceFiles(evidence, CARD_FILES);
      await expect(evidence).not.toContainText(VARIANT_TERMINAL);
    }
  });

  test("outside and unresolved styles appear under their own files", async ({
    page,
  }) => {
    await page.goto(`/view/${comparisonPaths.changed}/`);
    const evidence = await openChangesEvidence(page);
    await openStylesheetCards(evidence, 2);
    await expectEvidenceFiles(evidence, [
      [sheets.changed, [[UNRESOLVED_LEAD, [":root"]]]],
      [sheets.theme, [[OUTSIDE_LEAD, [".accent"]]]],
    ]);
    await expect(evidence.getByText(FILES_LEAD, { exact: true })).toBeVisible();
    expect((await evidenceSpacing(evidence)).cards).toEqual({
      gap: "10px",
      bodyPadding: "0px 12px 12px",
      sentenceMarginTop: "0px",
      sentencePaddingTop: "10px",
      sentenceBorderTop: "1px",
      stylesMarginTop: "8px",
      laterSentenceMarginTop: "",
    });
  });

  test("an excluded-only screen shows no comparison details and no comparison", async ({
    page,
  }) => {
    await page.goto(`/view/${comparisonPaths.unchanged}/`);
    await expect(page.locator("[data-workspace-status]")).toHaveText(
      "Unmodified",
    );
    // The canvas keeps the current frames, and no frame compares.
    await expect(page.locator(viewportFrame("mobile"))).toBeVisible();
    await awaitRoutedDetail(page, comparisonPaths.unchanged);
    await expectNoEvidence(page);
    await expectNoCompareModes(page);
    await expect(
      page.getByRole("button", { name: "Side by side", exact: true }),
    ).toBeHidden();
    await expect(comparisonFrames(page)).toHaveCount(0);
    await expect(outcomeLines(page)).toHaveCount(0);
    // An excluded screen stays out of Changes.
    await chooseFilter(page, "changed");
    await expect(navRow(page, comparisonPaths.unchanged)).toBeHidden();
  });
});
