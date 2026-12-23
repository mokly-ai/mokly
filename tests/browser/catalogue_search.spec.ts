/**
 * The catalogue's search under the shell design contract: the toggle in the
 * catalogue's head opens a field in its own row below the title, a closed
 * search filters nothing, and a tag that the right panel enters shows the
 * field.
 */

import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { formsChip, tourRow, welcomeRow } from "./browse_assertions.js";
import { test } from "./browser_test.js";
import {
  searchCatalogue,
  searchField,
  searchToggle,
} from "./catalogue_search.js";
import type {} from "./viewer_harness.js";
import { closeOpenSheet, openCatalogueSheet } from "./workspace_actions.js";

const WELCOME = "/view/example/screens/welcome/";

for (const width of [1280, 390])
  test(`the toggle opens a row of its own between the title and the filter at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(WELCOME);
    if (width < 900) await openCatalogueSheet(page);
    const toggle = searchToggle(page);
    const collapse = page.locator("[data-mokly-collapse]");
    await expect(searchField(page)).toBeHidden();
    await toggle.click();
    await expect(searchField(page)).toBeFocused();
    // Every other control of the head stays in view.
    await expect(collapse).toBeVisible();
    await expect(toggle).toBeVisible();
    // On a phone the open toggle's fill stays inside its larger press area.
    if (width < 900)
      await expect(toggle).toHaveCSS("background-clip", "content-box");
    const [head, field, nav] = await Promise.all([
      page.locator(".mbk-nav-head").boundingBox(),
      page.locator(".mbk-search").boundingBox(),
      page.locator(".mbk-nav").boundingBox(),
    ]);
    const next = await page
      .locator(".mbk-search-row + *")
      .evaluate((element) => element.getBoundingClientRect().top);
    if (!head || !field || !nav) throw new Error("the search is not drawn");
    expect(field.y).toBeGreaterThanOrEqual(head.y + head.height);
    expect(field.y + field.height).toBeLessThanOrEqual(next);
    expect(field.x).toBeGreaterThanOrEqual(nav.x);
    expect(field.x + field.width).toBeLessThanOrEqual(nav.x + nav.width);
  });

for (const close of ["Escape", "Close search", "the toggle"] as const)
  test(`${close} clears the query and closes the search`, async ({ page }) => {
    await page.goto(WELCOME);
    await searchCatalogue(page, "example/screens/details");
    await expect(page.locator(welcomeRow)).toBeHidden();
    if (close === "Escape") await searchField(page).press("Escape");
    else if (close === "Close search")
      await page.getByRole("button", { name: "Close search" }).click();
    else await searchToggle(page).click();
    await expect(searchField(page)).toBeHidden();
    await expect(searchField(page)).toHaveValue("");
    await expect(searchToggle(page)).toBeFocused();
    await expect(page.locator(welcomeRow)).toBeVisible();
  });

test("a search that a tag opened stays open when the reader empties it", async ({
  page,
}) => {
  await page.goto(WELCOME);
  await page.locator(formsChip).click();
  const field = searchField(page);
  await expect(page.locator(tourRow)).toBeHidden();
  await field.fill("");
  await expect(page.locator(tourRow)).toBeVisible();
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
});

test("a tag of the right panel shows the search with its term and keeps the focus on the tag", async ({
  page,
}) => {
  await page.goto(WELCOME);
  const field = searchField(page);
  await expect(field).toBeHidden();
  await page.locator(formsChip).focus();
  await page.keyboard.press("Enter");
  await expect(field).toBeVisible();
  await expect(field).toHaveValue("tag:forms");
  await expect(page.locator(formsChip)).toBeFocused();
  await expect(page.locator(tourRow)).toBeHidden();
});

test("a closed catalogue sheet keeps the search and its query", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WELCOME);
  await searchCatalogue(page, "tour");
  await closeOpenSheet(page);
  await expect(searchField(page)).toBeHidden();
  await openCatalogueSheet(page);
  await expect(searchField(page)).toBeVisible();
  await expect(searchField(page)).toHaveValue("tour");
  await expect(page.locator(welcomeRow)).toBeHidden();
});

test("an uncontrolled embedded root keeps a search that the reader empties, and Escape closes one with a query", async ({
  page,
}) => {
  const fixture = await viewerFixture();
  try {
    await page.goto(fixture.host.url);
    await page.waitForFunction(() => Boolean(window.viewerHarness));
    // The query of the host shows the field, which the reader did not open.
    await page.evaluate(() =>
      window.viewerHarness.start("one", {
        defaultSelection: { search: "no such entry" },
      }),
    );
    const root = page.locator("#one");
    const field = searchField(root);
    const rows = root.locator("a[data-nav-row]:visible");
    await expect(field).toHaveValue("no such entry");
    await expect(rows).toHaveCount(0);
    await field.fill("");
    await expect(rows).not.toHaveCount(0);
    await expect(field).toBeVisible();
    await field.pressSequentially("no");
    await field.fill("no such entry");
    await expect(rows).toHaveCount(0);
    await field.press("Escape");
    await expect(field).toBeHidden();
    await expect(field).toHaveValue("");
    await expect(rows).not.toHaveCount(0);
  } finally {
    await fixture.close();
  }
});
