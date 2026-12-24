import { expect } from "@playwright/test";

import { test as baseTest } from "./browser_test.js";
import { ownExampleServerUrl } from "./example_servers.js";
import { layer, layersTree, pressLayer } from "./layers_actions.js";
import { usageRow } from "./panel_parts.js";
import { openPanelTab, openUsage, setFrames } from "./workspace_actions.js";

const WORKSPACE_SETTINGS =
  /\/view\/example\/screens\/workspace-settings\/(?:\?|$)/;
const ACTION = /\/view\/example\/components\/action\//;

export function registerExampleNestedUsage(
  test = baseTest,
  origin = ownExampleServerUrl,
  /** Serve edits the props of an instance, and a static build lists them. */
  props: "form" | "list" = "form",
) {
  const running = {
    get url() {
      return origin()!;
    },
  };
  test("desktop: nested usage supports inspection, highlighting, and a round trip through the component", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${running.url}/view/example/screens/workspace-settings/`);
    // The Frames filter shows the Desktop Light frame alone.
    await setFrames(page, { desktop: true, mobile: false, dark: false });
    await openPanelTab(page, "Inspect");
    // Each row names its component and its instance id.
    const tree = layersTree(page);
    const row = (title: string) =>
      tree.getByRole("treeitem", { name: new RegExp(`^${title}\\b`, "u") });
    for (const title of ["Settings tools", "Toolbar"]) {
      await expect(row(title)).toHaveCount(1);
      await expect(row(title)).toHaveAttribute("aria-expanded", "false");
      await row(title).locator("[data-layer-disclosure]").click();
      await expect(row(title)).toHaveAttribute("aria-expanded", "true");
    }
    await expect(row("Action").first()).toBeVisible();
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
    // A press on its Layers row selects the Toolbar's nested Action, and
    // Inspect's Selection names its props and opens its component. The rows
    // stay open across the tabs.
    const action = layer(page, "Action · primary");
    await pressLayer(action, "Action · primary");
    await expect(action).toHaveAttribute("aria-selected", "true");
    const selection = page.locator('[data-inspect-section="selection"]');
    if (props === "form") {
      await expect(selection.getByLabel("Label", { exact: true })).toHaveValue(
        "Browse details",
      );
    } else {
      await expect(selection).toContainText("Browse details");
    }
    await selection.getByRole("link", { name: "Action", exact: true }).click();
    await expect(page).toHaveURL(ACTION);
    const usage = await openUsage(page);
    // The list has seven consumers, and shows the first five of them.
    await expect(usage.getByRole("listitem")).toHaveCount(5);
    await usage.getByRole("button", { name: "Show all 7" }).click();
    await expect(usage.getByRole("listitem")).toHaveCount(7);
    await usageRow(usage, "Workspace settings").click();
    await expect(page).toHaveURL(WORKSPACE_SETTINGS);
    await page.goBack();
    await expect(page).toHaveURL(ACTION);
    await page.goForward();
    await expect(page).toHaveURL(WORKSPACE_SETTINGS);
  });
}
