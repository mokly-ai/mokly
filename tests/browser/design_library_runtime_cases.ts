import { expect } from "@playwright/test";

import { test as baseTest } from "./browser_test.js";
import { ownExampleServerUrl } from "./example_servers.js";
import { layer, layersTree, pressLayer } from "./layers_actions.js";
import { openPanelTab, setFrames } from "./workspace_actions.js";

/** The Canvas tag search's own page, not one of its saved states. */
const TAG_SEARCH = /\/view\/design\/canvas\/search\/tags\/(?:\?|$)/;
const TAG_CHIP = /\/view\/design\/library\/controls\/tag-chip\//;

export function registerDesignLibraryRuntime(
  test = baseTest,
  origin = ownExampleServerUrl,
) {
  const running = {
    get url() {
      return origin()!;
    },
  };
  test("desktop: real design usage supports nested inspection, highlighting and a round trip through the library", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // The Canvas tag search opens Welcome with the tag picker open, so its
    // top bar holds Top bar → Tag picker → Tag chip.
    await page.goto(`${running.url}/view/design/canvas/search/tags/`);
    // The Frames filter shows the Desktop Light frame alone.
    await setFrames(page, { desktop: true, mobile: false, dark: false });
    await openPanelTab(page, "Inspect");
    // The Layers tree opens down to the outermost component, the Top bar,
    // and the reader opens the component rows down to the tag picker's
    // chips. Each row names its component and its instance id.
    const tree = layersTree(page);
    const row = (title: string) =>
      tree.getByRole("treeitem", { name: new RegExp(`^${title}\\b`, "u") });
    for (const title of ["Top bar", "Tag picker"]) {
      await expect(row(title)).toHaveCount(1);
      await expect(row(title)).toHaveAttribute("aria-expanded", "false");
      await row(title).locator("[data-layer-disclosure]").click();
      await expect(row(title)).toHaveAttribute("aria-expanded", "true");
    }
    await expect(row("Tag chip").first()).toBeVisible();
    const highlight = page.getByRole("switch", {
      name: "Highlight components",
      exact: true,
    });
    // The switch stands in the Browse tab.
    await openPanelTab(page, "Browse");
    await highlight.click();
    await expect(
      page.locator('.mbk-highlight-layer[data-highlight-viewport="desktop"]'),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
    await openPanelTab(page, "Inspect");
    // A press on its Layers row selects the tag picker's nested chip, and
    // Inspect's Selection names its props and opens its component. The rows
    // stay open across the tabs.
    const chip = layer(page, "Tag chip · forms");
    await pressLayer(chip, "Tag chip · forms");
    await expect(chip).toHaveAttribute("aria-selected", "true");
    const selection = page.locator('[data-inspect-section="selection"]');
    await expect(selection).toContainText("forms");
    await selection
      .getByRole("link", { name: "Tag chip", exact: true })
      .click();
    await expect(page).toHaveURL(TAG_CHIP);
    const usage = page.locator('[data-inspect-section="usage"]');
    await usage.locator(":scope > summary").click();
    await usage.getByRole("link", { name: "Tag search", exact: true }).click();
    await expect(page).toHaveURL(TAG_SEARCH);
    await page.goBack();
    await expect(page).toHaveURL(TAG_CHIP);
    await page.goForward();
    await expect(page).toHaveURL(TAG_SEARCH);
  });
}
