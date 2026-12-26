import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test as browserTest } from "./browser_test.js";
import {
  changesSectionPaths,
  test as changesTest,
} from "./changes_section_test.js";
import { changeCount } from "./changes_section_ui.js";
import { browseTab, dockButton } from "./panel_parts.js";
import type {} from "./viewer_harness.js";

changesTest(
  "g lists the changes in the catalogue, n steps through them, and g lists every entry again",
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/view/${changesSectionPaths.details}/`);
    const filter = page.locator('button[data-filter="changed"]');
    await expect(filter).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("main").focus();
    await page.keyboard.press("g");
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await expect(changeCount(page)).toHaveText("Change 2 of 5");
    await page.keyboard.press("Shift+N");
    await expect(page).toHaveURL(
      new RegExp(`/view/${changesSectionPaths.added}/`, "u"),
    );
    await expect(changeCount(page)).toHaveText("Change 1 of 5");
    await page.keyboard.press("n");
    await expect(page).toHaveURL(
      new RegExp(`/view/${changesSectionPaths.details}/`, "u"),
    );
    await expect(changeCount(page)).toHaveText("Change 2 of 5");
    await page.keyboard.press("g");
    await expect(filter).toHaveAttribute("aria-pressed", "false");
  },
);

browserTest(
  "i opens Inspect in the compact viewer only from inside its root",
  async ({ page }) => {
    const fixture = await viewerFixture();
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(fixture.host.url);
      await page.waitForFunction(() => Boolean(window.viewerHarness));
      // The harness has no control outside the viewer until the host adds one.
      await page.evaluate(() => {
        const button = document.createElement("button");
        button.textContent = "Host action";
        document.body.prepend(button);
        window.viewerHarness.start("one", { responsive: true });
      });
      const browse = dockButton(page, "Browse");
      await expect(browse).toBeVisible();
      const host = page.getByRole("button", { name: "Host action" });
      await host.focus();
      await page.keyboard.press("i");
      await expect(host).toBeFocused();
      await expect(browse).toBeVisible();

      await browse.focus();
      await page.keyboard.press("i");
      await expect(page.getByRole("tab", { selected: true })).toHaveText(
        "Inspect",
      );
      await expect(
        page.getByRole("button", { name: "Close panel" }),
      ).toBeVisible();
      await page.keyboard.press("b");
      await expect(page.getByRole("tab", { selected: true })).toHaveText(
        "Browse",
      );
      const mobile = browseTab(page).getByRole("checkbox", {
        name: /^Mobile/u,
      });
      await mobile.press("i");
      await expect(page.getByRole("tab", { name: "Inspect" })).toBeFocused();
    } finally {
      await fixture.close();
    }
  },
);
