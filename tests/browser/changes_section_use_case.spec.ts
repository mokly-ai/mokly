/**
 * A use case that Changes lists, on the Changes section catalogue: Tour, whose
 * second step, Check the details, shows the changed Details screen. The use
 * case reads Changed in its canvas section's head, in its own head and in the
 * compact layout's entry bar. Its Changes section holds one
 * `Changed step:` line, with no compare modes, and the line's link opens the
 * step's screen.
 */

import { expect } from "@playwright/test";

import {
  changesSectionPaths,
  test,
  tourSteps,
} from "./changes_section_test.js";
import { changeCount } from "./changes_section_ui.js";
import { openChanges } from "./panel_actions.js";
import { browseTab, changesSection } from "./panel_parts.js";

test.describe("in the canvas layout", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test("a listed use case reads Changed, and its Changes section holds its changed step, without compare modes", async ({
    page,
  }) => {
    await page.goto(`/view/${changesSectionPaths.tour}/`);
    // Outside its frames' documents, the section's only status text is its
    // head's.
    await expect(
      page
        .locator('[data-canvas-section="use-case"]')
        .getByText("Changed", { exact: true }),
    ).toBeVisible();
    await expect(
      browseTab(page)
        .getByRole("region", { name: "Details" })
        .getByText("Changed", { exact: true }),
    ).toBeVisible();

    await openChanges(page);
    await expect(changeCount(page)).toHaveText("Change 3 of 5");
    await expect(changesSection(page).getByText(/^Changed step:/u)).toHaveText([
      `Changed step: ${tourSteps[1]}`,
    ]);
    await expect(
      changesSection(page).getByRole("group", { name: "Comparison mode" }),
    ).toHaveCount(0);
  });

  test("a changed step's link opens its screen, which has a Changes section", async ({
    page,
  }) => {
    await page.goto(`/view/${changesSectionPaths.tour}/`);
    await openChanges(page);
    await changesSection(page)
      .getByRole("link", { name: tourSteps[1], exact: true })
      .click();
    await expect(page).toHaveURL(`/view/${changesSectionPaths.details}/`);
    await expect(changesSection(page)).toBeVisible();
    await expect(changeCount(page)).toHaveText("Change 2 of 5");
  });
});

test.describe("in the compact layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the entry bar names a listed use case Changed", async ({ page }) => {
    await page.goto(`/view/${changesSectionPaths.tour}/`);
    await expect(
      page.locator("[data-entry-bar]").getByText("Changed", { exact: true }),
    ).toBeVisible();
  });
});
