/**
 * The catalogue's search in a browser spec. The toggle in the catalogue's head
 * opens the row of the search field, and in the compact layout the catalogue
 * is a sheet that the dock opens first.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { openCatalogueSheet } from "./panel_actions.js";

/** The search field of a page or of one viewer root, which can be hidden. */
export function searchField(scope: Page | Locator): Locator {
  return scope.locator("[data-mokly-search]");
}

/** The toggle in the catalogue's head that opens and closes the search. */
export function searchToggle(scope: Page | Locator): Locator {
  return scope.getByRole("button", { name: "Search catalogue", exact: true });
}

/** Show the search field, if it does not show yet, and return it. */
export async function openSearch(scope: Page | Locator): Promise<Locator> {
  const field = searchField(scope);
  await expect(field).toBeAttached();
  if (!(await field.isVisible())) {
    if (!(await searchToggle(scope).isVisible()))
      await openCatalogueSheet(scope);
    if (!(await field.isVisible())) await searchToggle(scope).click();
  }
  await expect(field).toBeVisible();
  return field;
}

/** Search the catalogue for `query`, through the field that the toggle opens. */
export async function searchCatalogue(
  scope: Page | Locator,
  query: string,
): Promise<void> {
  const field = await openSearch(scope);
  await field.fill(query);
}
