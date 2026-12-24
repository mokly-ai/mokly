import { expect, type Page } from "@playwright/test";

import { searchCatalogue } from "./catalogue_search.js";
import { isCurrentPaneFetch } from "./comparison_frames.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  changesPaths,
  changesRows,
  chooseFilter,
  comparisonIndex,
  navFolder,
  navRow,
  showMode,
} from "./comparison_ui.js";
import { mainHeading } from "./main_heading.js";
import { usageTitles } from "./panel_parts.js";
import {
  chooseViewport,
  openCatalogueSheet,
  openUsage,
} from "./workspace_actions.js";

/** Visible catalogue rows, by entry path. */
function visibleRows(page: Page): Promise<string[]> {
  return page.locator("nav.mbk-nav a[data-nav-row]").evaluateAll((rows) =>
    rows
      .filter((row) => row.checkVisibility())
      .map((row) => row.getAttribute("data-entry-id") ?? "")
      .sort(),
  );
}

/** A folder's count, its visible child rows, and its visible current entries. */
function folderFacts(page: Page, folder: string) {
  return navFolder(page, folder).evaluate((group) => {
    const rows = [...group.children].filter(
      (child) =>
        child.tagName !== "SUMMARY" &&
        !child.hasAttribute("hidden") &&
        getComputedStyle(child).display !== "none",
    );
    return {
      count: Number(
        group.querySelector(":scope > summary .mbk-nav-count")?.textContent ??
          "0",
      ),
      rows: rows.length,
      current: [
        ...group.querySelectorAll<HTMLElement>(
          "a[data-nav-row]:not([data-nav-removed])",
        ),
      ]
        .filter((row) => row.checkVisibility())
        .map((row) => row.dataset["entryId"] ?? "")
        .sort(),
    };
  });
}

/**
 * Rows and counts use one visibility rule: a folder counts the child rows it
 * shows. When given, its visible current entries match the index.
 */
async function expectFolder(
  page: Page,
  folder: string,
  current?: readonly string[],
): Promise<void> {
  await expect
    .poll(async () => {
      const facts = await folderFacts(page, folder);
      return (
        facts.rows > 0 &&
        facts.count === facts.rows &&
        (!current || facts.current.join() === [...current].sort().join())
      );
    }, folder)
    .toBe(true);
}

test("Changes lists, counts and marks exactly the entries the index includes", async ({
  page,
  request,
  baseURL,
}) => {
  const index = await comparisonIndex(request, baseURL);
  const included = changesPaths(index);
  expect(included).toHaveLength(29);
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await expect(
    page.locator('button[data-filter="changed"] .mbk-nav-filter-count'),
  ).toHaveText(String(included.length));
  // The tree lists no variants, so only an entry without a parent has a row.
  for (const entry of [...index.screens, ...index.components].filter(
    ({ variantOf }) => variantOf === undefined,
  )) {
    const row = navRow(page, entry.path);
    if (entry.changes?.included)
      await expect(row, entry.path).toHaveAttribute("data-changed", "true");
    else await expect(row, entry.path).not.toHaveAttribute("data-changed");
  }
  // A changed or removed variant shows as its current parent's row, which
  // stays unmarked itself while only a variant changed.
  const { current, shown } = changesRows(index, included, [
    comparisonPaths.taskList,
    comparisonPaths.lightOnlyParent,
  ]);
  // All shows each screen row and no variant. Changes shows the current rows
  // that stand for the included screens.
  const screens = (changes: boolean) =>
    changes
      ? shown.filter((path) => path.startsWith("screens/") && current.has(path))
      : index.screens
          .filter((entry) => entry.path.startsWith("screens/"))
          .filter((entry) => !entry.variantOf)
          .map((entry) => entry.path);
  await expectFolder(page, "screens", screens(false));
  await expectFolder(page, "components");

  await chooseFilter(page, "changed");
  await expect.poll(() => visibleRows(page)).toEqual(shown);
  await expect(navRow(page, comparisonPaths.quietParent)).not.toHaveAttribute(
    "data-changed",
  );
  await expect(navRow(page, comparisonPaths.quietParent)).toHaveAttribute(
    "data-changed-variants",
    "true",
  );
  await expectFolder(page, "screens", screens(true));
  await expectFolder(page, "components");
  await expect(
    page.locator('button[data-filter="changed"] .mbk-nav-filter-count'),
  ).toHaveText(String(included.length));
});

test("an affected consumer stays out of Changes while its changed component lists it", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.component}/`);
  const usage = await openUsage(page);
  const affected = usage.locator('[data-inspect-section="affected"]');
  await expect(affected.getByRole("heading")).toHaveText(
    "Affected screens and components 4",
  );
  await expect(usageTitles(affected)).toHaveText([
    "Toolbar",
    "Changed screen",
    "Consumer screen",
    "Former screen · Removed",
  ]);
  await chooseFilter(page, "changed");
  await expect(navRow(page, comparisonPaths.consumer)).toBeHidden();
  await expect(navRow(page, comparisonPaths.changed)).toBeVisible();
  await chooseFilter(page, "all");
  // All restores the default, which closes the folder off the active route.
  await navFolder(page, "screens").locator(":scope > summary").click();
  await expect(navRow(page, comparisonPaths.consumer)).toBeVisible();
  await expect(navRow(page, comparisonPaths.consumer)).not.toHaveAttribute(
    "data-changed",
  );
});

test("Changed navigation preserves collapsed unrelated groups", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await chooseFilter(page, "changed");
  const components = navFolder(page, "components");
  await expect(components).toHaveAttribute("open", "");
  await components.locator(":scope > summary").click();
  await expect(components).not.toHaveAttribute("open", "");

  await navRow(page, comparisonPaths.darkOnly).click();

  await expect(mainHeading(page, "Dusk screen")).toBeVisible();
  await expect(page.locator('button[data-filter="changed"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(components).not.toHaveAttribute("open", "");
});

test("editing an active filter reveals newly matching groups", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await chooseFilter(page, "changed");
  const components = navFolder(page, "components");
  await components.locator(":scope > summary").click();
  await expect(components).not.toHaveAttribute("open", "");

  await searchCatalogue(page, "bold");

  await expect(components).toHaveAttribute("open", "");
  // The tree lists no variants, so the bold variant's parent row matches.
  await expect(navRow(page, comparisonPaths.quietParent)).toBeVisible();
  await expect(navRow(page, comparisonPaths.changed)).toBeHidden();
});

test("clearing filtering keeps the destination folder open", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.changed}/`);
  // The default closes the folder off the active route.
  const components = navFolder(page, "components");
  await expect(components).not.toHaveAttribute("open", "");
  await chooseFilter(page, "changed");

  await navRow(page, comparisonPaths.component).click();
  await expect(mainHeading(page, "Card")).toBeVisible();
  await chooseFilter(page, "all");

  await expect(components).toHaveAttribute("open", "");
  await expect(navRow(page, comparisonPaths.component)).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("Changes keeps resized navigation across diff modes and screen navigation", async ({
  page,
}) => {
  await page.setViewportSize({ height: 900, width: 1_280 });
  const reviews: string[] = [];
  page.on("request", (request) => {
    if (
      request.url().includes("/mokly-viewer/diffs/") ||
      isCurrentPaneFetch(request)
    )
      reviews.push(request.url());
  });
  await page.goto(`/view/${comparisonPaths.changed}/`);
  await chooseFilter(page, "changed");
  await chooseViewport(page, "desktop");
  const nav = page.locator("[data-mokly-nav]");
  const handle = page.getByRole("separator", {
    name: "Resize navigation panel",
  });
  await expect(handle).toBeVisible();
  // The handle reports the rendered navigation width before any drag.
  await expect
    .poll(
      async () =>
        Math.round((await nav.boundingBox())?.width ?? 0) ===
        Number(await handle.getAttribute("aria-valuenow")),
    )
    .toBe(true);
  const start = Number(await handle.getAttribute("aria-valuenow"));
  const grip = await handle.boundingBox();
  if (!grip) throw new Error("navigation resize bounds unavailable");
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 100);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 + 64, grip.y + 100);
  await page.mouse.up();
  await expect(handle).toHaveAttribute("aria-valuenow", String(start + 64));
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(start + 64, 0);
  expect(reviews).toEqual([]);

  // Overlay compares the Desktop frame of each scheme, Light and Dark, so
  // their two stacks hold four versions.
  await showMode(page, "Overlay", 4);
  await expect(handle).toHaveAttribute("aria-valuenow", String(start + 64));
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  // One arrow key moves the divider by its 16 px step.
  const stepped = start + 64 - 16;
  await expect(handle).toHaveAttribute("aria-valuenow", String(stepped));
  for (const mode of ["Difference", "Current"] as const) {
    await page
      .getByRole("group", { name: "Comparison mode" })
      .getByRole("button", { name: mode, exact: true })
      .click();
    await expect(handle).toBeVisible();
    await expect
      .poll(async () => (await nav.boundingBox())?.width)
      .toBeCloseTo(stepped, 0);
  }
  await chooseFilter(page, "all");
  await navRow(page, comparisonPaths.unchanged).click();
  await expect(mainHeading(page, "Stable screen")).toBeVisible();
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(stepped, 0);
  await page.reload();
  await expect
    .poll(async () => (await nav.boundingBox())?.width)
    .toBeCloseTo(stepped, 0);
  await page.setViewportSize({ height: 844, width: 390 });
  await openCatalogueSheet(page);
  await expect(nav).toBeVisible();
  await expect(handle).toBeHidden();
});
