import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { nestedScriptNotice } from "./navigation_error_allowances.js";
import {
  routeNavigationNestedFrame,
  startNavigationFixture,
  type NavigationFixture,
} from "./navigation_fixture.js";

let navigation: NavigationFixture;

const HOME_ROW = 'a[data-nav-row][data-route="fixture/nested/home/index.html"]';
/** Any nav row of Home's variants, which the tree never draws. */
const VARIANT_ROWS =
  'a[data-nav-row][data-route^="fixture/nested/home/"][data-route$="/index.html"]:not([data-route="fixture/nested/home/index.html"])';
test.beforeAll(async () => {
  navigation = await startNavigationFixture();
});

test.afterAll(async () => {
  await navigation?.close();
});

test.beforeEach(async ({ page, allowBrowserError }) => {
  allowBrowserError(nestedScriptNotice);
  await routeNavigationNestedFrame(page);
});

/** Inspect's Variants list. */
function variants(page: Page) {
  return page.getByRole("region", { name: "Variants" });
}

test("the tree lists no variants, and Inspect opens one with its parent's row current", async ({
  page,
}) => {
  await page.goto(`${navigation.url}/view/fixture/nested/home/`);
  await expect(page.locator(HOME_ROW)).toHaveAttribute("aria-current", "page");
  await expect(page.locator(VARIANT_ROWS)).toHaveCount(0);
  await expect(page.locator("[data-nav-variants-toggle]")).toHaveCount(0);

  await variants(page).getByRole("link", { name: "Empty workspace" }).click();
  await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/empty\/$/);
  await expect(page.locator("#mb-main h2")).toHaveText("Empty workspace");
  await expect(page.locator(HOME_ROW)).toHaveAttribute("aria-current", "page");
  await expect(
    variants(page).getByRole("link", { name: "Empty workspace" }),
  ).toHaveAttribute("aria-current", "page");
  // The Path row links the variant's parent segment to the parent's page.
  const crumbLink = page
    .locator("[data-inspect-path]")
    .getByRole("link", { name: "home", exact: true });
  await expect(crumbLink).toHaveAttribute("href", "/view/fixture/nested/home/");

  await page.goBack();
  await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/view\/fixture\/nested\/home\/empty\/$/);
  await expect(page.locator(HOME_ROW)).toHaveAttribute("aria-current", "page");
});

test("search through a variant title keeps its parent row visible", async ({
  page,
}) => {
  await page.goto(`${navigation.url}/view/fixture/nested/details/`);

  await page.fill("[data-mokly-search]", "Empty workspace");
  await expect(page.locator(HOME_ROW)).toBeVisible();
  await expect(page.locator(VARIANT_ROWS)).toHaveCount(0);
  await expect(
    page.locator('a[data-nav-row][data-route="other/extra/index.html"]'),
  ).toBeHidden();

  await page.fill("[data-mokly-search]", "extra");
  await expect(page.locator(HOME_ROW)).toBeHidden();

  await page.fill("[data-mokly-search]", "");
  await expect(page.locator(HOME_ROW)).toBeVisible();
});
