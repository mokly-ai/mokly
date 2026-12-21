import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

import type { CatalogueReadModel, ViewerSelection } from "@mokly/viewer";

import { test } from "./browser_test.js";
import { followupFixture } from "./viewer_followup_fixture.js";
import type {} from "./viewer_harness.js";
import { screenVariantCatalogue } from "./viewer_variant_catalogue.js";

let fixture: Awaited<ReturnType<typeof followupFixture>>;

test.beforeAll(async () => {
  fixture = await followupFixture(
    '[ {slug: "error", title: "Save failed", props: {}} ]',
  );
});

test.afterAll(async () => fixture?.close());

async function openScreenVariantViewer(page: Page, controlled: boolean) {
  const catalogue = JSON.stringify(screenVariantCatalogue(fixture.index));
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(
    ({ catalogue, controlled }) => {
      window.viewerHarness.start("screen-variants", {
        controlled,
        source: JSON.parse(catalogue) as CatalogueReadModel,
        defaultSelection: {
          screenPath: "home",
          view: "changes",
          viewport: "both",
          colorScheme: "light",
        },
      });
    },
    { catalogue, controlled },
  );
}

/** The last selection that the embedded viewer reported. */
function lastSelection(page: Page) {
  return page.evaluate(
    () =>
      window.viewerHarness
        .get("screen-variants")
        .events.filter((event) => event.name === "selection")
        .at(-1)?.value,
  );
}

test("Changes opens the parent, and the Variants list proposes its variant with the kept viewport and scheme", async ({
  page,
}) => {
  const parent = 'a[data-nav-row][data-route="home/index.html"]';
  const variant = '[data-inspect-variant="home/error"]';
  // A click under Changes never changes the Browse selection, so the variant
  // keeps the viewport and the scheme of the selection, not its first
  // changed view, Mobile · Dark.
  const keptView = expect.objectContaining({
    screenPath: "home/error",
    viewport: "both",
    colorScheme: "light",
  });

  await openScreenVariantViewer(page, false);
  expect(
    await page.evaluate(() =>
      window.viewerHarness
        .get("screen-variants")
        .events.filter((event) => event.name === "error"),
    ),
  ).toEqual([]);
  // The catalogue lists no variants, so the parent's row opens the parent.
  await page.locator(parent).click();
  await expect(page.locator("#screen-variants h2")).toHaveText("Home");
  await page.locator(variant).click();
  await expect(page.locator("#screen-variants h2")).toHaveText("Save failed");
  expect(await lastSelection(page)).toEqual(keptView);

  await page.reload();
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await openScreenVariantViewer(page, true);
  await page.locator(variant).click();
  await expect(page.locator("#screen-variants h2")).toHaveText("Home");
  const proposal = await lastSelection(page);
  expect(proposal).toEqual(keptView);
  await page.evaluate((selection) => {
    window.viewerHarness
      .get("screen-variants")
      .setSelection(selection as ViewerSelection);
  }, proposal);
  await expect(page.locator("#screen-variants h2")).toHaveText("Save failed");
});
