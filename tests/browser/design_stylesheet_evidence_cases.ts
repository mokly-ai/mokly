import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  evidenceHeaders,
  evidenceSpacing,
  expectEvidenceFiles,
  expectExcludedFiles,
  openStylesheetCards,
  type EvidenceFile,
} from "./comparison_evidence_cards.js";
import {
  MATCHED_LEAD,
  PAGE_FILES_LEAD,
  PAGE_MATCHED_LEAD,
  PAGE_OUTSIDE_LEAD,
  PAGE_UNRESOLVED_LEAD,
  UNNAMED_LEAD,
} from "./comparison_evidence_page.js";
import { designDocumentFixture } from "./component_design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";

const STYLES = "generated/styles.css";
const PAGE_FILES: EvidenceFile[] = [
  ["styles/actions.css", [[PAGE_OUTSIDE_LEAD, [".action"]]]],
  [
    "styles/handbook.css",
    [
      [PAGE_MATCHED_LEAD, ["article h2"]],
      [PAGE_UNRESOLVED_LEAD, [":root"]],
    ],
  ],
];
const MATCHED_FILES: EvidenceFile[] = [
  [STYLES, [[MATCHED_LEAD, [".example-head", "main a"]]]],
];

export function registerDesignStylesheetEvidence() {
  test.beforeEach(({ allowBrowserError, baseURL }) =>
    documentFavicon(allowBrowserError, baseURL!),
  );
  const { designDocumentUrl } = designDocumentFixture();

  test.describe("desktop stylesheet evidence designs", () => {
    test.use({ viewport: { width: 1440, height: 1000 } });

    test("each file's sentence and styles sit under it with the card spacing", async ({
      page,
    }) => {
      for (const [route, expected, laterSentenceMarginTop] of [
        ["design/canvas/evidence/styles", MATCHED_FILES, ""],
        ["design/canvas/evidence/page", PAGE_FILES, "12px"],
      ] as const) {
        await page.goto(designDocumentUrl(route, "desktop"));
        const evidence = page.locator(".cv-evidence .mbk-comparison-evidence");
        await openStylesheetCards(evidence, expected.length);
        await expectEvidenceFiles(evidence, expected);
        expect((await evidenceSpacing(evidence)).cards, route).toEqual({
          gap: "10px",
          bodyPadding: "0px 12px 12px",
          sentenceMarginTop: "0px",
          sentencePaddingTop: "10px",
          sentenceBorderTop: "1px",
          stylesMarginTop: "8px",
          laterSentenceMarginTop,
        });
      }

      await page.goto(
        designDocumentUrl("design/canvas/evidence/styles/unnamed", "desktop"),
      );
      const evidence = page.locator(".cv-evidence .mbk-comparison-evidence");
      const cards = await openStylesheetCards(evidence, 1);
      await expectEvidenceFiles(evidence, [[STYLES, [[UNNAMED_LEAD, []]]]]);
      await expect(evidenceHeaders(cards)).toHaveAccessibleName(
        "styles.css generated/",
      );
    });

    test("the shared Excluded and Matched card spaces its excluded file and excluded content with the card spacing", async ({
      page,
    }) => {
      for (const route of [
        "design/canvas/evidence/styles/excluded",
        "design/canvas/evidence/styles",
      ]) {
        await page.goto(designDocumentUrl(route, "desktop"));
        const evidence = page.locator(".cv-evidence .mbk-comparison-evidence");
        await openStylesheetCards(evidence, 1);
        await expectEvidenceFiles(evidence, MATCHED_FILES);
        await expectExcludedFiles(evidence, ["generated/excluded.css"]);
        const spacing = await evidence.evaluate((card) =>
          [...card.querySelectorAll(":scope > .mbk-evidence-files ~ *")].map(
            (element) =>
              `${element.tagName.toLowerCase()} ${getComputedStyle(element).marginTop}`,
          ),
        );
        // The excluded sentence, its lead and its list, then Welcome's
        // excluded content, each list followed by fourteen pixels.
        expect(spacing, route).toEqual(["p 14px", "p 8px", "ul 8px", "p 14px"]);
      }
    });

    test("the changed page opens as one document, which has no comparison controls", async ({
      page,
    }) => {
      await page.goto(
        designDocumentUrl("design/canvas/evidence/page/inspect", "desktop"),
      );
      await page
        .getByRole("region", { name: "Panel", exact: true })
        .getByRole("link", { name: "Changes", exact: true })
        .click();
      await expect(page).toHaveURL(
        designDocumentUrl("design/canvas/evidence/page", "desktop"),
      );
      await expect(page.locator(".mbk-nav-filter-count")).toHaveText(["5"]);
      await expect(
        page.getByRole("list", { name: "Comparison mode" }),
      ).toHaveCount(0);
      await expect(
        page.locator('.cv-frame[data-cv-kind="document"]'),
      ).toContainText("Next steps");
      const evidence = page.locator(".cv-evidence [data-page-evidence]");
      await expect(evidence).toContainText(PAGE_FILES_LEAD);
      await openStylesheetCards(evidence, 2);
      await expectEvidenceFiles(evidence, PAGE_FILES);
    });

    test("an affected screen opens in its comparison", async ({ page }) => {
      await page.goto(
        designDocumentUrl("design/canvas/components/usage", "desktop"),
      );
      await page
        .locator('[data-usage-section="affected"]')
        .getByRole("link", { name: "Welcome" })
        .click();
      await expect(page).toHaveURL(
        designDocumentUrl("design/canvas/components/affected", "desktop"),
      );
      // Welcome stays out of Changes and shows no status, yet it compares
      // its two versions side by side.
      await expect(page.locator(".mbk-nav-filter-count")).toHaveText(["4"]);
      await expect(page.locator(".mbk-entry-status")).toHaveCount(0);
      await expect(page.locator(".cv-frame:visible .cv-frame-side")).toHaveText(
        ["Before", "Current"],
      );
    });
  });

  // A phone shows the comparison with its panel sheet closed, so the desktop
  // artboard shows the comparison details.
  test("desktop: an affected screen's details name the changed component and return to it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      designDocumentUrl("design/canvas/components/affected", "desktop"),
    );
    await expect(
      page
        .getByRole("list", { name: "Comparison mode" })
        .getByRole("link", { name: "Side by side", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    const evidence = page.locator(".cv-evidence [data-workspace-evidence]");
    await expect(evidence.locator(":scope > p")).toHaveText([
      "Changed component: Action",
      "Changed components that this screen uses affect its preview.",
    ]);
    await expect(evidence).not.toContainText("No changes to this screen.");
    await evidence.getByRole("link", { name: "Action", exact: true }).click();
    await expect(page).toHaveURL(
      designDocumentUrl("design/canvas/components/compare/current", "desktop"),
    );
  });
}
