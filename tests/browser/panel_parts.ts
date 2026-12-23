/**
 * The parts of the right panel that browser specs read: the Browse tab, its
 * Variants list, and the Used by section with its lists. The hosted viewer's
 * specs read the same parts through
 * `packages/app/src/_tests_/viewer/panel-parts.ts`, so a change that moves a
 * part changes its locator here once for every spec.
 */

import type { Locator, Page } from "@playwright/test";

/**
 * How a read treats a part that assistive technology does not see: a part in
 * a tab that is not selected, or beneath a dialog, which makes the page inert.
 */
export interface PartOptions {
  includeHidden?: boolean;
}

/** The body of the Browse tab, the first tab of the right panel. */
export function browseTab(
  scope: Page | Locator,
  { includeHidden = false }: PartOptions = {},
): Locator {
  return scope.getByRole("tabpanel", {
    name: "Browse",
    exact: true,
    includeHidden,
  });
}

/** Which kind of Variants row to read, and how to treat a hidden one. */
export interface VariantRowOptions extends PartOptions {
  role?: "link" | "button";
}

/**
 * A row of the Browse tab's Variants list by its title, whatever its state or
 * its mark says: a link to a saved variant or a removed row, or the button of
 * a variant set's own example.
 */
export function variantRow(
  scope: Page | Locator,
  title: string,
  { role = "link", includeHidden = false }: VariantRowOptions = {},
): Locator {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const name = new RegExp(`^${escaped}(?: · Removed| · Moved| Changed)?$`, "u");
  return scope
    .locator('[data-inspect-section="variants"]')
    .getByRole(role, { name, includeHidden });
}

/** The Used by section at the end of the Browse tab, shown or not. */
export function usageSection(scope: Page | Locator): Locator {
  return scope.locator('[data-inspect-section="usage"]');
}

/** The titles of the rows that link their consumers, in one list or in both. */
export function usageTitles(list: Locator): Locator {
  return list.locator("a .mbk-usage-title");
}

/** The row that links the consumer of this title, whatever its use says. */
export function usageRow(list: Locator, title: string): Locator {
  return list.getByRole("link", {
    name: new RegExp(`^${title}(?: (?:Nested use, )?\\d+ instances?)?$`, "u"),
  });
}
