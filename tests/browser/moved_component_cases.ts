/** A moved component's variants, run against one host. */

import { expect, type Page } from "@playwright/test";

import { PROPS_SECTION_SHOWN } from "../../packages/viewer/src/shell/props_section.js";

import { movedFixturePaths as moves } from "../helpers/moved_fixture_sources.js";

import type { test as baseTest } from "./browser_test.js";
import { expectHostPath } from "./entry_hosts.js";
import { ACTION, dot, row, type MovedHost } from "./moved_rows.js";
import { openPropsFold, revealInPanel } from "./workspace_actions.js";

/**
 * The Variants list of the moved Action: its own example, then its
 * variants, each with its changed mark. Ghost and Iconic changed beyond the
 * move, Primary only moved, and Secondary was removed.
 */
const ROWS = [
  "Action",
  "Primary",
  "Ghost (changed)",
  "Iconic (changed)",
  "Secondary · Removed",
];

/** Each Variants row's label, with ` (changed)` when it carries the mark. */
function variantRows(page: Page): Promise<string[]> {
  return page
    .locator('[data-inspect-section="variants"] [data-inspect-variant]')
    .evaluateAll((rows) =>
      rows.map((row) => {
        const mark = row.querySelector("[data-inspect-variant-changed]");
        const label = [...row.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join("")
          .trim();
        return `${label}${mark ? " (changed)" : ""}`;
      }),
    );
}

/**
 * Expect the shown entry's status in the entry's head, the Variants list, and
 * the checked row of the routed variant, whose frame is selected.
 */
async function expectVariants(
  page: Page,
  status: string,
  checked?: string,
): Promise<void> {
  await expect(page.locator("[data-workspace-status]")).toHaveText(status);
  await expect.poll(() => variantRows(page)).toEqual(ROWS);
  if (checked !== undefined)
    await expect(
      page.locator('[data-inspect-section="variants"] [data-checked]'),
    ).toContainText(checked);
}

/** Register the moved component cases on `host`, which `test` serves. */
export function registerMovedComponentCases(
  test: typeof baseTest,
  host: MovedHost,
): void {
  test("a moved component's variants read their own changes, never the move", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // The entry's head describes the shown views, so Ghost's metadata-only
    // change reads Unmodified there; Variants marks the variant's own change,
    // never the move. The tree lists no variants, so the Action's row stands
    // for them, carries their mark, and stays in the Changes filter.
    for (const [entry, status, checked] of [
      [moves.unchangedMovedVariant, "Unmodified", "Primary"],
      [moves.metadataMovedVariant, "Unmodified", "Ghost"],
      [moves.nestedMovedVariant, "Changed", "Iconic"],
    ] as const) {
      await host.open(page, entry);
      await expectVariants(page, status, checked);
      await expect(row(page, entry)).toHaveCount(0);
      await expect(row(page, ACTION)).toHaveAttribute("aria-current", "page");
      expect(await dot(page, ACTION)).not.toBe("none");
    }
    await page.locator('[data-filter="changed"]').click();
    await expect(row(page, ACTION)).toBeVisible();
  });

  test("a variant deleted during its parent's move opens with that parent's workspace", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await host.open(page, moves.removedActionVariant);
    await expectVariants(page, "Removed", "Secondary");
    // Props shows the removed variant's saved props.
    if (PROPS_SECTION_SHOWN)
      await expect(await openPropsFold(page)).toContainText("Go back");
  });

  test("a moved variant keeps the nested inputs it changed in its comparison details", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await host.open(page, moves.nestedMovedVariant);
    const evidence = page.locator("[data-workspace-evidence]");
    await revealInPanel(page, evidence);
    // The fixture renders both schemes, so each view names its own input.
    for (const viewport of ["mobile", "desktop"])
      for (const scheme of ["light", "dark"])
        await expect(
          evidence.getByRole("heading", {
            name: `Icon · glyph · ${viewport} · ${scheme}`,
          }),
        ).toBeVisible();
    await expect(evidence.locator("pre")).toHaveText(
      Array.from({ length: 4 }, () => [/arrow/u, /chevron/u]).flat(),
    );
  });

  registerMovedParentNavigation(test, host);
}

/**
 * Register the navigation case on `host`, which `test` serves: a catalogue
 * row opens the moved parent through the host's own address. Each embedded
 * adapter runs this case alone.
 */
export function registerMovedParentNavigation(
  test: typeof baseTest,
  host: MovedHost,
): void {
  test("a moved parent lists its removed variant from the first paint after navigation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    let release = () => {};
    let fetching = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const fetched = new Promise<void>((resolve) => (fetching = resolve));
    await page.route(
      `**/mokly-viewer/entries/${ACTION}.json`,
      async (route) => {
        fetching();
        await held;
        await route.continue();
      },
    );
    await host.open(page, moves.moveIcon);
    const opened = new URL(page.url());
    await page
      .locator(
        '[data-nav-disclosure="folder:components:branch/moves/current"] > summary',
      )
      .click();
    await row(page, ACTION).click();
    await expectHostPath(page, host, ACTION);
    // The row adds no query or hash to the address that the host opened.
    const routed = new URL(page.url());
    expect([routed.search, routed.hash]).toEqual([opened.search, opened.hash]);
    await fetched;
    await expect.poll(() => variantRows(page)).toEqual(ROWS);
    release();
    await expectVariants(page, "Unmodified");
  });
}
