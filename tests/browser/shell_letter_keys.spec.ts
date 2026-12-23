import { expect } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test as browserTest } from "./browser_test.js";
import { changesTabPaths, test as changesTest } from "./changes_tab_test.js";
import { changeCount } from "./changes_tab_ui.js";
import { browseTab } from "./panel_parts.js";
import type {} from "./viewer_harness.js";

changesTest(
  "c opens Changes and n steps through its change list",
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/view/${changesTabPaths.details}/`);
    await expect(page.getByRole("tab", { name: "Changes" })).toBeVisible();
    await page.getByRole("main").focus();
    await page.keyboard.press("c");
    await expect(page.getByRole("tab", { selected: true })).toHaveText(
      "Changes",
    );
    await expect(changeCount(page)).toHaveText("Change 2 of 5");
    await page.keyboard.press("Shift+N");
    await expect(page).toHaveURL(`/view/${changesTabPaths.added}/`);
    await expect(changeCount(page)).toHaveText("Change 1 of 5");
    await page.keyboard.press("n");
    await expect(page).toHaveURL(`/view/${changesTabPaths.details}/`);
    await expect(changeCount(page)).toHaveText("Change 2 of 5");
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
      const dock = page.getByRole("group", { name: "Canvas controls" });
      const browse = dock.getByRole("button", { name: "Browse" });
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
