/**
 * Shared steps of the specs that use Inspect's Layers tree: the tree and its
 * rows by their names, the opening of a component row, which the default
 * depth keeps closed, and the choice of a layer by a press on its row.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { revealInPanel } from "./panel_actions.js";

/** Inspect's Layers tree, as a tree widget. */
export const layersTree = (scope: Page | Locator) =>
  scope.getByRole("tree", { name: "Layers" });

/** A row of the Layers tree by its whole name, such as `Action · primary`. */
export const layer = (scope: Page | Locator, name: string) =>
  layersTree(scope).getByRole("treeitem", { name, exact: true });

/** The marked row of the Layers tree, the selection's row. */
export const markedLayer = (scope: Page | Locator) =>
  layersTree(scope).getByRole("treeitem", { selected: true });

/** Expect the tree to mark one row, whose whole name is `name`. */
export async function expectMarkedLayer(
  scope: Page | Locator,
  name: string,
): Promise<void> {
  await expect(markedLayer(scope)).toHaveCount(1);
  await expect(markedLayer(scope)).toHaveAccessibleName(name);
}

/** The head of the Layers tree, with its label and its lines. */
export const layersHead = (scope: Page | Locator) =>
  scope.getByRole("region", { name: "Layers" }).locator(".mbk-layers-head");

/** Open a closed row of the Layers tree by a press on its disclosure. */
export async function openLayer(
  scope: Page | Locator,
  name: string,
): Promise<void> {
  const row = layer(scope, name);
  await revealInPanel(scope, row);
  await expect(row).toHaveAttribute("aria-expanded", "false");
  // The disclosure is the row's chevron, which assistive technology skips
  // because the row itself states and takes its open state.
  await row.locator("[data-layer-disclosure]").click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
}

/**
 * Choose a layer: open the component rows that hold it, which the default
 * depth keeps closed, from the outermost, then press its row.
 */
export async function chooseLayer(
  scope: Page | Locator,
  name: string,
  holders: readonly string[] = [],
): Promise<void> {
  for (const holder of holders) await openLayer(scope, holder);
  const row = layer(scope, name);
  await revealInPanel(scope, row);
  await pressLayer(row, name);
  await expect(row).toHaveAttribute("aria-selected", "true");
}

/**
 * Press a row on its name, as a reader does. The centre of a deep row can
 * fall on its disclosure, whose press opens the row and selects nothing. A
 * row's name is its whole name before the quiet detail after ` · `.
 */
export async function pressLayer(row: Locator, name: string): Promise<void> {
  const [own = name] = name.split(" · ");
  await row.getByText(own, { exact: true }).click();
}

/**
 * The room around the marked row inside the rows' scroll region, in pixels:
 * from the region's top to the row, and from the row to the region's end.
 * The region has no role of its own, so the row's scroller finds it.
 */
export function markedRowRoom(
  scope: Page | Locator,
): Promise<{ above: number; below: number }> {
  return markedLayer(scope).evaluate((row) => {
    const region = row.closest(".mbk-layers-scroll");
    if (!region) throw new Error("the marked row has no scroll region");
    const top = region.getBoundingClientRect().top + region.clientTop;
    const { top: rowTop, bottom: rowBottom } = row.getBoundingClientRect();
    return {
      above: rowTop - top,
      below: top + region.clientHeight - rowBottom,
    };
  });
}

/**
 * Expect the marked row to stand fully in the rows' region with a row of
 * room, 24px, below it, once the region settles, such as after a phone's
 * sheet lowers.
 */
export async function expectMarkedRowRoom(
  scope: Page | Locator,
): Promise<void> {
  await expect
    .poll(async () => (await markedRowRoom(scope)).below)
    .toBeGreaterThanOrEqual(24 - 0.05);
  expect((await markedRowRoom(scope)).above).toBeGreaterThanOrEqual(-0.05);
}
