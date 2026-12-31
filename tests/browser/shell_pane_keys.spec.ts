import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { openSearch } from "./catalogue_search.js";

const WELCOME = "/view/example/screens/welcome/";

test("F6 cycles visible panes in both directions from the catalogue search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(WELCOME);
  const catalogue = page.getByRole("button", { name: "Collapse all" });
  const canvas = page.getByRole("main");
  const panel = page.getByRole("tab", { name: "Browse" });
  await expect(panel).toBeVisible();
  const search = await openSearch(page);
  await search.focus();

  for (const pane of [canvas, panel, catalogue, canvas]) {
    await page.keyboard.press("F6");
    await expect(pane).toBeFocused();
  }
  // The canvas is a region, not a control, so its keyboard focus draws no mark.
  await expect(canvas).toHaveCSS("outline-style", "none");
  await search.focus();
  for (const pane of [panel, canvas, catalogue, panel]) {
    await page.keyboard.press("Shift+F6");
    await expect(pane).toBeFocused();
  }
  await expect(search).toHaveValue("");
});

test("F6 skips closed compact sheets and includes the open catalogue sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WELCOME);
  const canvas = page.getByRole("main");
  const catalogue = page.getByRole("button", { name: "Collapse all" });
  const dock = page.getByRole("group", { name: "Canvas controls" });
  const open = dock.getByRole("button", { name: "Catalogue" });
  await expect(dock.getByRole("button", { name: "Browse" })).toBeVisible();
  await open.focus();
  await page.keyboard.press("Shift+F6");
  await expect(canvas).toBeFocused();

  await open.click();
  await expect(catalogue).toBeVisible();
  await page.getByRole("button", { name: "Close catalogue" }).focus();
  await page.keyboard.press("F6");
  await expect(canvas).toBeFocused();
  await page.keyboard.press("Shift+F6");
  await expect(catalogue).toBeFocused();
});
