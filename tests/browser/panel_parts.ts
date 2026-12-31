/**
 * The locators of the right panel and of the compact layout's dock for the
 * browser specs. The specs of the hosted viewer import the ones that they use
 * through `packages/app/src/_tests_/viewer/panel-parts.ts`. The actions on
 * these parts are in `panel_actions.ts`.
 */

import type { Locator, Page } from "@playwright/test";

/** The body of the Browse tab, the first tab of the right panel. */
export function browseTab(scope: Page | Locator): Locator {
  return scope.getByRole("tabpanel", { name: "Browse", exact: true });
}

/** The Changes section of the Browse tab, where the entry has it. */
export function changesSection(scope: Page | Locator): Locator {
  return browseTab(scope).getByRole("region", { name: "Changes", exact: true });
}

/** A toggle of the Frames filter in the Browse tab. */
export type FramesToggleName = "mobile" | "desktop" | "light" | "dark";

/**
 * One checkbox of the Frames filter, or each one when no name is given, in a
 * tab that is selected or not.
 */
export function framesToggle(
  scope: Page | Locator,
  name?: FramesToggleName,
): Locator {
  return scope.locator(
    `[type="checkbox"][data-frames-toggle${name ? `="${name}"` : ""}]`,
  );
}

/**
 * A button of the compact layout's dock: Catalogue, Fit, or the right panel's
 * control, which has the name of the panel's current tab.
 */
export function dockButton(
  scope: Page | Locator,
  name: string | RegExp,
): Locator {
  return scope
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name });
}

/**
 * How a read treats a part that assistive technology does not see: a part in
 * a tab that is not selected, or beneath a dialog, which makes the page inert.
 */
export interface PartOptions {
  includeHidden?: boolean;
}

/** The Variants section of the Browse tab. */
export function variantsSection(
  scope: Page | Locator,
  { includeHidden = false }: PartOptions = {},
): Locator {
  return scope.getByRole("region", {
    name: "Variants",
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
  return variantsSection(scope, { includeHidden }).getByRole(role, {
    name,
    includeHidden,
  });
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
