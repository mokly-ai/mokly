import { expect, type Page } from "@playwright/test";

import { accentFill } from "./browse_assertions.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  changedDot,
  changedText,
  chooseFilter,
  inspectVariant,
  navRow,
} from "./comparison_ui.js";
import { inspectHead, inspectTitle } from "./inspect_head.js";

/** Whether a row of the Variants list carries the changed dot. */
async function marked(page: Page, path: string): Promise<boolean> {
  return (
    (await inspectVariant(page, path)
      .locator("[data-inspect-variant-changed]")
      .count()) === 1
  );
}

test("Changes shows a changed variant's parent with its mark, lists no variants, and the Variants list marks them", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.unchanged}/`);
  await chooseFilter(page, "changed");

  const card = navRow(page, comparisonPaths.component);
  await expect(card).toHaveAttribute("data-changed", "true");
  await expect(card).toHaveAttribute("data-changed-variants", "true");
  for (const variant of [
    comparisonPaths.changedVariant,
    comparisonPaths.addedVariant,
    comparisonPaths.removedVariant,
    comparisonPaths.quietVariant,
  ])
    await expect(navRow(page, variant)).toHaveCount(0);

  await card.click();
  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.component}/`),
  );
  await expect(
    inspectVariant(page, comparisonPaths.changedVariant),
  ).toBeVisible();
  expect(await marked(page, comparisonPaths.changedVariant)).toBe(true);
  expect(await marked(page, comparisonPaths.addedVariant)).toBe(true);
  // A removed row names its state in its label instead of the dot.
  await expect(inspectVariant(page, comparisonPaths.removedVariant)).toHaveText(
    "Archived · Removed",
  );
  expect(await marked(page, comparisonPaths.removedVariant)).toBe(false);
});

test("Changes opens an unmodified parent itself, and the Variants list marks its changed variant", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.unchanged}/`);
  await chooseFilter(page, "changed");
  const tag = navRow(page, comparisonPaths.quietParent);
  await expect(tag).not.toHaveAttribute("data-changed", "true");
  await expect(tag).toHaveAttribute("data-changed-variants", "true");

  await tag.click();

  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.quietParent}/$`),
  );
  await expect(tag).toHaveAttribute("aria-current", "page");
  await expect(
    inspectVariant(page, comparisonPaths.quietVariant),
  ).toBeVisible();
  expect(await marked(page, comparisonPaths.quietVariant)).toBe(true);
  expect(await marked(page, comparisonPaths.quietSibling)).toBe(false);
  await expect(page.locator('button[data-filter="changed"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("the changed mark draws one trailing dot the reader can hear", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.unchanged}/`);
  await chooseFilter(page, "changed");
  const dot = { color: accentFill, content: '""', radius: "50%", width: "6px" };

  expect(await changedDot(page, comparisonPaths.component)).toEqual(dot);
  expect(await changedDot(page, comparisonPaths.quietParent)).toEqual(dot);
  expect(await changedText(page, comparisonPaths.component)).toBe("block");

  await navRow(page, comparisonPaths.component).click();
  await expect(navRow(page, comparisonPaths.component)).toHaveAttribute(
    "aria-current",
    "page",
  );
  // The current row keeps the accent dot on its soft accent fill.
  expect(await changedDot(page, comparisonPaths.component)).toEqual(dot);

  await chooseFilter(page, "all");
  expect((await changedDot(page, comparisonPaths.unchanged)).content).toBe(
    "none",
  );
  expect(await changedText(page, comparisonPaths.unchanged)).toBe("none");
});

test("a removed variant of a surviving parent opens from the Variants list", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.component}/`);
  // The parent's own page and row render before the check.
  await expect(page.locator("#mb-main h2").first()).toHaveText("Card");
  await expect(navRow(page, comparisonPaths.component)).toBeVisible();
  await expect(navRow(page, comparisonPaths.removedVariant)).toHaveCount(0);

  await inspectVariant(page, comparisonPaths.removedVariant).click();

  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.removedVariant}/`),
  );
  // The entry's head names the surviving parent.
  await expect(inspectTitle(page)).toHaveText("Card");
  await expect(page.locator("[data-workspace-status]")).toHaveText("Removed");
  // The surviving parent keeps its own status, so the stage names the variant.
  await expect(
    page.getByRole("heading", {
      name: "This variant was removed",
      exact: true,
    }),
  ).toBeVisible();
  // The entry's head links back to the surviving parent in its Variant of row.
  await expect(
    inspectHead(page).getByRole("link", { name: "Card", exact: true }),
  ).toHaveAttribute("href", `/view/${comparisonPaths.component}/`);
  await expect(navRow(page, comparisonPaths.component)).toHaveAttribute(
    "aria-current",
    "page",
  );
});
