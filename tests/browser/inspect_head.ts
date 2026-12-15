/**
 * The entry's head in a browser spec: the routed entry's title and the change
 * status beside it. The right panel keeps the head mounted in either layout,
 * also while its Changes tab is selected, so a check of the text needs no
 * tab; a check of the layout first shows the Browse tab.
 */

import type { Locator, Page } from "@playwright/test";

/**
 * The entry's head, the section named `Details`: the title, the status,
 * the description and the Details rows.
 */
export function inspectHead(scope: Page | Locator): Locator {
  return scope.locator('[data-inspect-section="details"]');
}

/** The routed entry's title in its head. */
export function inspectTitle(scope: Page | Locator): Locator {
  return inspectHead(scope).locator("h2");
}

/** The change status beside the title in the entry's head, such as `Changed`. */
export function inspectStatus(scope: Page | Locator): Locator {
  return inspectHead(scope).locator(".mbk-entry-status");
}
