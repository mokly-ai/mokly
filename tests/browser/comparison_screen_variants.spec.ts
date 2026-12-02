/**
 * Screen variants in Changes on the copied comparison output, under the
 * variant navigation contract. The tree lists no variants: Changes shows the
 * screen parent whose variant changed or was removed, with the changed mark,
 * and its row opens the parent. Inspect's Variants list marks the changed
 * variant, names the removed one, and opens each. A removed variant opens its
 * previous version and links back to its parent.
 */

import { expect } from "@playwright/test";

import { accentFill } from "./browse_assertions.js";
import { comparisonPaths, test } from "./comparison_test.js";
import {
  changedDot,
  changedText,
  chooseFilter,
  inspectVariant,
  navRow,
} from "./comparison_ui.js";
import { inspectHead } from "./inspect_head.js";
import { previousVersionLabel } from "./previous_version.js";

test("Changes opens an unmodified screen parent, and Inspect marks its changed variant and opens it", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.unchanged}/`);
  await chooseFilter(page, "changed");
  const parent = navRow(page, comparisonPaths.screenParent);
  await expect(parent).not.toHaveAttribute("data-changed", "true");
  await expect(parent).toHaveAttribute("data-changed-variants", "true");
  await expect(navRow(page, comparisonPaths.screenVariant)).toHaveCount(0);

  await parent.click();

  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.screenParent}/$`, "u"),
  );
  const variant = inspectVariant(page, comparisonPaths.screenVariant);
  await expect(variant.locator("[data-inspect-variant-changed]")).toHaveCount(
    1,
  );
  await expect(
    inspectVariant(page, comparisonPaths.screenSibling).locator(
      "[data-inspect-variant-changed]",
    ),
  ).toHaveCount(0);

  await variant.click();
  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.screenVariant}/`, "u"),
  );
  await expect(page.locator("#mb-main h2").first()).toHaveText("Save failed");
  // The tree lists no variants, so the parent's row is the current row.
  await expect(parent).toHaveAttribute("aria-current", "page");
  await expect(page.locator('button[data-filter="changed"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("the changed mark draws one trailing dot on a screen parent", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.unchanged}/`);
  await chooseFilter(page, "changed");
  const dot = { color: accentFill, content: '""', radius: "50%", width: "6px" };

  expect(await changedDot(page, comparisonPaths.screenParent)).toEqual(dot);
  expect(await changedText(page, comparisonPaths.screenParent)).toBe("block");

  await chooseFilter(page, "all");
  expect((await changedDot(page, comparisonPaths.unchanged)).content).toBe(
    "none",
  );
});

test("a removed screen variant of a surviving parent opens from Inspect's Variants list", async ({
  page,
}) => {
  await page.goto(`/view/${comparisonPaths.screenParent}/`);
  await expect(page.locator("#mb-main h2").first()).toHaveText(
    "Workspace screen",
  );
  await expect(navRow(page, comparisonPaths.screenRemovedVariant)).toHaveCount(
    0,
  );
  const removed = inspectVariant(page, comparisonPaths.screenRemovedVariant);
  await expect(removed).toHaveText("Workspace deleted · Removed");

  await removed.click();

  await expect(page).toHaveURL(
    new RegExp(`/view/${comparisonPaths.screenRemovedVariant}/`, "u"),
  );
  await expect(page.locator("#mb-main h2").first()).toHaveText(
    "Workspace deleted",
  );
  await expect(page.locator("[data-workspace-status]")).toHaveText("Removed");
  await expect(previousVersionLabel(page)).toHaveText(
    "Showing previous version",
  );
  await expect(
    page.frameLocator("[data-mokly-preview] iframe").first().locator("h1"),
  ).toHaveText("Workspace deleted");
  // Inspect's head names the surviving parent in its Variant of row.
  await expect(
    inspectHead(page).getByRole("link", {
      name: "Workspace screen",
      exact: true,
    }),
  ).toHaveAttribute("href", `/view/${comparisonPaths.screenParent}/`);
});
