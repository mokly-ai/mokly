import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { designDocumentFixture } from "./component_design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";

/** Run the same assertions against each catalogue delivery. */
export function registerComponentDesignSelection() {
  test.beforeEach(({ allowBrowserError, baseURL }) => {
    documentFavicon(allowBrowserError, baseURL!);
  });
  const { designDocumentUrl } = designDocumentFixture();

  // A phone draws no catalogue, so the desktop artboard shows the membership.
  test("desktop: a removed variant's changed parent stands for it in Changes", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      designDocumentUrl("design/canvas/components/removed", "desktop"),
    );
    // The removal branch removed Compact and Farewell, its former consumer.
    await expect(page.locator(".mbk-nav-filter-count")).toHaveText("2");
    const changed = page.locator(
      '.mbk-nav-scroll [data-nav-row][data-changed="true"]:not([data-nav-removed]):visible',
    );
    await expect(changed).toHaveCount(1);
    await expect(changed).toContainText(["Action"]);
    // The catalogue lists no variants, so the Action's row is current.
    await expect(
      page.locator(".mbk-nav-scroll a[aria-current='page']"),
    ).toContainText("Action");
  });

  test("a removed consumer keeps independent Changes membership", async ({
    page,
  }) => {
    // A desktop's catalogue lists Farewell's own Removed row, counts it with
    // the removed variant, and marks only the Action changed, which stands
    // for its removed variant.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(
      designDocumentUrl("design/canvas/components/removed/consumer", "desktop"),
    );
    await expect(page.locator(".mbk-nav-filter-count")).toHaveText("2");
    await expect(page.locator(".mbk-nav-scroll a")).toContainText([
      "Farewell · Removed",
    ]);
    await expect(
      page.locator(".mbk-nav-scroll a", { hasText: "Compact" }),
    ).toHaveCount(0);
    await expect(
      page.locator(
        '.mbk-nav-scroll [data-nav-row][data-changed="true"]:not([data-nav-removed]):visible',
      ),
    ).toHaveCount(1);
    // A phone draws no catalogue; its Changes tab counts Farewell first
    // among the branch's two changes.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(
      designDocumentUrl(
        "design/canvas/components/removed/consumer-changes",
        "mobile",
      ),
    );
    await expect(
      page.getByText("Change 1 of 2", { exact: true }),
    ).toBeVisible();
  });
}
