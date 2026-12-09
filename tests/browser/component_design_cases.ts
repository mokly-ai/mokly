import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { designDocumentFixture } from "./component_design_fixture.js";
import { designCases } from "./design_catalogue.js";
import { builtCatalogueDelivery } from "./design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";

/** The path of the Canvas design family. */
const CANVAS_ROOT = "design/canvas/";

/**
 * Every screen of the Canvas design family, from the frozen inventory,
 * grouped by its folder under the family's path. A screen at the family's
 * root, such as the overview, is a group of its own.
 */
const CANVAS_FOLDERS = new Map<string, string[]>();
for (const { kind, path } of designCases)
  if (kind === "screen" && path.startsWith(CANVAS_ROOT)) {
    const [folder] = path.slice(CANVAS_ROOT.length).split("/");
    const group = `${CANVAS_ROOT}${folder}`;
    CANVAS_FOLDERS.set(group, [...(CANVAS_FOLDERS.get(group) ?? []), path]);
  }

const VIEWPORTS = {
  desktop: { width: 1440, height: 1000 },
  mobile: { width: 390, height: 844 },
} as const;

/**
 * The rows that a desktop catalogue marks changed where only the Action
 * changed: its own row, which also stands for its changed variants, because
 * the catalogue lists no variants.
 */
const CHANGED_ROWS = ["Action"] as const;

/**
 * The rows that a desktop catalogue marks changed where Welcome also changed
 * its own props: Welcome's own row, then the changed Action's rows. A phone
 * draws no catalogue.
 */
const DIRECT_ROWS = {
  desktop: ["Welcome", ...CHANGED_ROWS],
  mobile: [],
} as const;

/** Run the same assertions against each catalogue delivery. */
export function registerComponentDesign() {
  test.beforeEach(({ allowBrowserError, baseURL }) => {
    documentFavicon(allowBrowserError, baseURL!);
  });
  const { designDocumentUrl } = designDocumentFixture();

  // A document's width does not depend on its delivery, so Serve alone
  // checks that each Canvas artboard fits its viewport. One test for each
  // Canvas folder and viewport visits the folder's designs in turn, so a new
  // screen joins its folder's test, and a soft assertion names each design
  // that overflows.
  if (!builtCatalogueDelivery())
    for (const [viewport, size] of Object.entries(VIEWPORTS))
      for (const [folder, routes] of CANVAS_FOLDERS)
        test(`every Canvas ${viewport} artboard of ${folder} fits its viewport's width`, async ({
          page,
        }) => {
          await page.setViewportSize(size);
          for (const route of routes) {
            await page.goto(designDocumentUrl(route, viewport));
            const overflow = await page.evaluate(
              () => document.documentElement.scrollWidth > window.innerWidth,
            );
            expect
              .soft(overflow, `${route} ${viewport} has no document overflow`)
              .toBe(false);
          }
        });

  for (const viewport of ["desktop", "mobile"] as const) {
    test.describe(`${viewport} component designs`, () => {
      test.use({ viewport: VIEWPORTS[viewport] });
      if (!builtCatalogueDelivery() && viewport === "desktop")
        test("the failed story shows one Expanded · Light pair side by side", async ({
          page,
        }) => {
          await page.goto(
            designDocumentUrl("design/canvas/stories/failed/changes", viewport),
          );
          const frames = page
            .locator('.cv-frames[data-cv-compare="side-by-side"]')
            .getByRole("figure");
          await expect(frames).toHaveCount(2);
          for (const side of ["before", "after"]) {
            const frame = page.locator(
              `[data-cv-frame="expanded-light"][data-cv-side="${side}"]`,
            );
            await expect(frames.and(frame)).toBeVisible();
          }
        });

      // The usage list reads the same on a phone, so the desktop alone
      // checks it.
      if (viewport === "desktop")
        test("a component-only change lists the component, not its affected screens", async ({
          page,
        }) => {
          await page.goto(
            designDocumentUrl("design/canvas/components/usage", "desktop"),
          );
          await expect(
            page.locator('[data-usage-section="affected"]').getByRole("link"),
          ).toHaveText(["Welcome", "Details"]);
          await expect(page.locator(".mbk-nav-filter-count")).toHaveText(["4"]);
          const changed = page.locator(
            '.mbk-nav-scroll [data-nav-row][data-changed="true"]:not([data-nav-removed]):visible',
          );
          await expect(changed).toHaveCount(CHANGED_ROWS.length);
          await expect(changed).toContainText([...CHANGED_ROWS]);
        });

      // Welcome also changed the label that it gives its own Action, so it
      // keeps its own Changes row beside the component change: a desktop
      // catalogue counts and lists it, the stepper counts it in both
      // viewports, and the current version shows the new label.
      test("an independent screen change keeps its own Changes row", async ({
        page,
      }) => {
        await page.goto(
          designDocumentUrl(
            "design/canvas/components/affected/direct",
            viewport,
          ),
        );
        await expect(page.locator(".mbk-nav-filter-count")).toHaveText(
          viewport === "desktop" ? ["5"] : [],
        );
        await expect(page.locator(".cv-stepper-count")).toHaveText(
          "Change 1 of 5",
        );
        await expect(
          page.locator('.cv-frame[data-cv-side="after"]:visible'),
        ).toContainText("View details");
        const changed = page.locator(
          '.mbk-nav-scroll [data-nav-row][data-changed="true"]:not([data-nav-removed]):visible',
        );
        await expect(changed).toHaveCount(DIRECT_ROWS[viewport].length);
        await expect(changed).toContainText([...DIRECT_ROWS[viewport]]);
      });
    });
  }
}
