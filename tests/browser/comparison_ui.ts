/**
 * Shared actions for the comparison UI specs on the copied comparison output.
 * Every read targets the immutable copy; nothing here mocks a read model.
 */

import {
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from "@playwright/test";

import { navRowSelector } from "./nav_reveal.js";
import { usageSection } from "./panel_parts.js";
import { openPanelTab } from "./workspace_actions.js";

/** The index fields the comparison UI specs compare with the shell. */
export interface ComparisonIndexEntry {
  path: string;
  title: string;
  variantOf?: string;
  previousPath?: string;
  changes?: { included: boolean; kind: string; status: string };
}

export interface ComparisonIndex {
  changesStatus: string;
  comparisonUrl: string;
  screens: ComparisonIndexEntry[];
  components: ComparisonIndexEntry[];
  pages?: ComparisonIndexEntry[];
  documents?: ComparisonIndexEntry[];
  removedEntries: {
    entry: ComparisonIndexEntry & { kind: string };
    snapshotId: string;
  }[];
}

/** Read the copied output's index through the same host as the shell. */
export async function comparisonIndex(
  request: APIRequestContext,
  baseURL: string | undefined,
): Promise<ComparisonIndex> {
  const response = await request.get(`${baseURL}/mokly-viewer/index.json`);
  expect(response.ok()).toBe(true);
  return (await response.json()) as ComparisonIndex;
}

/** Every current path the index includes in Changes, then every removed one. */
export function changesPaths(index: ComparisonIndex): string[] {
  const current = [
    ...index.screens,
    ...index.components,
    ...(index.pages ?? []),
    ...(index.documents ?? []),
  ]
    .filter((entry) => entry.changes?.included)
    .map((entry) => entry.path);
  return [...current, ...index.removedEntries.map(({ entry }) => entry.path)];
}

/**
 * The current entries, and the rows that Changes shows for `included`, the
 * paths it lists, plus `containers`. The tree lists no variants, so a variant
 * shows as its current parent's row. A removed variant whose parent is gone
 * keeps its own row.
 */
export function changesRows(
  index: ComparisonIndex,
  included: readonly string[],
  containers: readonly string[],
): { current: Set<string>; shown: string[] } {
  const entries = [...index.screens, ...index.components];
  const current = new Set(entries.map(({ path }) => path));
  const parent = new Map(
    [...entries, ...index.removedEntries.map(({ entry }) => entry)].flatMap(
      ({ path, variantOf }) =>
        variantOf !== undefined && current.has(variantOf)
          ? [[path, variantOf] as const]
          : [],
    ),
  );
  const shown = new Set([
    ...included.map((path) => parent.get(path) ?? path),
    ...containers,
  ]);
  return { current, shown: [...shown].sort() };
}

/** The historical snapshot id of one removed entry. */
export function snapshotOf(index: ComparisonIndex, entryPath: string): string {
  const record = index.removedEntries.find(
    ({ entry }) => entry.path === entryPath,
  );
  if (!record) throw new Error(`${entryPath} is not a removed entry`);
  // A snapshot id is a SHA-256 digest in lowercase hexadecimal.
  expect(record.snapshotId, `${entryPath} snapshot id`).toMatch(
    /^[a-f0-9]{64}$/u,
  );
  return record.snapshotId;
}

/** The catalogue row of one entry. */
export function navRow(page: Page, entryPath: string): Locator {
  return page.locator(`nav.mbk-nav ${navRowSelector(entryPath)}`);
}

/** One row of the Variants list, by its variant's path. */
export function inspectVariant(page: Page, path: string): Locator {
  return page
    .getByRole("region", { name: "Variants" })
    .locator(`[data-inspect-variant="${path}"]`);
}

/** The trailing changed dot the stylesheet draws, or `none` when unmarked. */
export function changedDot(page: Page, entryPath: string) {
  return navRow(page, entryPath).evaluate((row) => {
    const style = getComputedStyle(row, "::after");
    return {
      color: style.backgroundColor,
      content: style.content,
      radius: style.borderTopLeftRadius,
      width: style.width,
    };
  });
}

/** How the row's accessible change wording resolves for assistive tech. */
export function changedText(page: Page, entryPath: string) {
  return navRow(page, entryPath)
    .locator(".mbk-nav-changed-text")
    .evaluate((mark) => getComputedStyle(mark).display);
}

/** One authored folder group of the catalogue navigation. */
export function navFolder(page: Page, folderPath: string): Locator {
  return page.locator(
    `nav.mbk-nav details[data-nav-folder="folder:${folderPath}"]`,
  );
}

/** Switch the catalogue filter and wait until the shell applied it. */
export async function chooseFilter(
  page: Page,
  value: "all" | "changed",
): Promise<void> {
  const button = page.locator(`button[data-filter="${value}"]`);
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

/** The value of `data-compare-mode` that each diff mode draws on the frames. */
export const COMPARE_MODES = {
  "Side by side": "side",
  Overlay: "overlay",
  Difference: "difference",
  Swipe: "swipe",
} as const;

/** A diff mode, by its name on the band. */
export type DiffMode = keyof typeof COMPARE_MODES;

/** A diff mode, by the `data-compare-mode` that it draws. */
export type CompareMode = (typeof COMPARE_MODES)[DiffMode];

/** A comparison mode, by its name on the band: Current or a diff mode. */
export type ModeName = "Current" | DiffMode;

/** The comparison mode buttons by their visible names. */
export function modeButton(page: Page, name: ModeName): Locator {
  return page
    .getByRole("group", { name: "Comparison mode" })
    .getByRole("button", { name, exact: true });
}

/**
 * Choose a comparison mode: open the right panel's Changes tab, which holds
 * the band, press the mode, and wait until the band marks it pressed.
 */
export async function chooseMode(page: Page, name: ModeName): Promise<void> {
  await openPanelTab(page, "Changes");
  await modeButton(page, name).click();
  await expect(modeButton(page, name)).toHaveAttribute("aria-pressed", "true");
}

/** Every version's frame that the canvas compares on its frames. */
export function comparisonFrames(page: Page): Locator {
  return page.locator("[data-mokly-stage] iframe[data-mokly-comparison-frame]");
}

/**
 * The compare on the canvas, which names its entry in `data-diff-screen` and
 * is busy while its comparison or its documents load.
 */
export function compareStage(page: Page): Locator {
  return page.locator("[data-diff-screen]");
}

/**
 * The state that the canvas holds in place of its frames, `Loading
 * comparison…` or the failure with Try again. It exists only while the
 * comparison loads or failed, and it never holds a pane.
 */
export function compareState(page: Page): Locator {
  return page.locator("[data-diff-stage]");
}

/**
 * Choose a diff mode and wait for its frames to hold the loaded versions:
 * `frames` pane documents in all, two for each compared frame of Overlay,
 * Difference or Swipe, such as eight for the four frames of a wide canvas,
 * and two for the compared frame of Side by side.
 */
export async function showMode(
  page: Page,
  name: DiffMode,
  frames: number,
): Promise<void> {
  await chooseMode(page, name);
  await expect(
    page.locator(
      `[data-mokly-stage] [data-compare-mode="${COMPARE_MODES[name]}"]`,
    ),
  ).not.toHaveCount(0);
  await expect(comparisonFrames(page)).toHaveCount(frames);
}

/**
 * Expect the routed entry of a page or of one viewer's root to offer no
 * compare mode, as an Unmodified view without a changed component and a
 * removed screen do: its Changes tab, when it has one, shows no band, so the
 * check never passes only because Inspect is the selected tab or the compact
 * layout's panel sheet is closed. Call it once the entry's detail settled,
 * such as after `awaitRoutedDetail`.
 */
export async function expectNoCompareModes(
  scope: Page | Locator,
): Promise<void> {
  const changes = scope.getByRole("tab", {
    name: "Changes",
    exact: true,
    includeHidden: true,
  });
  // The tab stands in the panel's sheet in the compact layout, which
  // `openPanelTab` opens.
  if (await changes.count()) await openPanelTab(scope, "Changes");
  await expect(
    scope.getByRole("group", { name: "Comparison mode" }),
  ).toBeHidden();
}

/**
 * Expect the routed entry of a page or of one viewer's root, whose shown
 * status is Added, to offer Current alone: its Changes tab's `Comparison
 * mode` group holds one tile, Current, which shows. Call it once the
 * entry's detail settled, such as after `awaitRoutedDetail`.
 */
export async function expectCurrentAlone(scope: Page | Locator): Promise<void> {
  await openPanelTab(scope, "Changes");
  const modes = scope.getByRole("group", { name: "Comparison mode" });
  await expect(modes).toMatchAriaSnapshot(`
    - group "Comparison mode":
      - /children: equal
      - button "Current" [pressed]
  `);
}

/**
 * The outcome line of each compared frame, which the band lists in a diff
 * mode, such as `Desktop · Light · Screen changed`, in the frames' order.
 */
export function outcomeLines(scope: Page | Locator): Locator {
  return scope
    .getByRole("list", { name: "Compared frames" })
    .getByRole("listitem");
}

/**
 * Wait until the shell shows `entryPath` and has applied its entry detail.
 * The Path row of the entry's head names the routed entry in the same render
 * that starts the detail load, in either layout and while another tab is
 * selected, and the stage and the Used by section show that load until it
 * settles. A rejected detail fails the wait. The detail can still make an entry comparison-eligible, so every
 * check that the comparison band is absent waits for this first.
 */
export async function awaitRoutedDetail(
  scope: Page | Locator,
  entryPath: string,
): Promise<void> {
  await expect(scope.locator("[data-inspect-path] code")).toHaveText(entryPath);
  await expect(
    scope.locator('[data-mokly-stage][aria-busy="true"]'),
  ).toHaveCount(0);
  // A rejected detail leaves a failure in place of the routed stage.
  await expect(scope.locator("[data-mokly-stage]")).not.toHaveCount(0);
  await expect(usageSection(scope).locator('p[role="status"]')).toHaveCount(0);
}
