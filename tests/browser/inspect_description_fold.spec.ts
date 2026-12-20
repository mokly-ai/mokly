/**
 * The description in the entry's head, in the right panel's narrow width: a
 * description of more than three lines shows three, with a down arrow that
 * shows the rest and then folds it again. A description of one line shows
 * whole, with no arrow.
 */

import { expect, type Locator } from "@playwright/test";

import { test } from "./browser_test.js";
import { renderWithShellStyles } from "./shell_styles_page.js";

/** The count of lines that the reader sees of a description. */
function visibleLines(description: Locator) {
  return description.evaluate((element) => {
    const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
    return Math.round(element.getBoundingClientRect().height / lineHeight);
  });
}

test("a description of more than three lines shows three, and the arrow unfolds and folds the rest", async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await renderWithShellStyles(
    page,
    new URL("./inspect_description_fold_entry.tsx", import.meta.url),
  );
  const pricing = page.getByRole("region", { name: "Details" }).filter({
    has: page.getByRole("heading", { name: "Pricing" }),
  });
  const description = pricing.getByText("The pricing page", { exact: false });

  const more = pricing.getByRole("button", { name: "Show more" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => visibleLines(description)).toBe(3);

  await more.click();
  const less = pricing.getByRole("button", { name: "Show less" });
  await expect(less).toHaveAttribute("aria-expanded", "true");
  await expect.poll(() => visibleLines(description)).toBeGreaterThan(3);

  await less.click();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect.poll(() => visibleLines(description)).toBe(3);

  const signIn = page.getByRole("region", { name: "Details" }).filter({
    has: page.getByRole("heading", { name: "Sign in" }),
  });
  await expect(signIn.getByText("The sign-in page.")).toBeVisible();
  await expect(signIn.getByRole("button")).toHaveCount(0);
});
