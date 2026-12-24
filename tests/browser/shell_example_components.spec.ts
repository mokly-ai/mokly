/**
 * The example's React components in the shell on the example Serve host,
 * under the component explorer and controls contracts: live edits through
 * the sidecar, the Used by consumers, each view's actual render context, and
 * Inspect's sections.
 */

import {
  expect,
  type FrameLocator,
  type Locator,
  type Page,
} from "@playwright/test";

import { test } from "./browser_test.js";
import { selectionValue } from "./canvas_selection_actions.js";
import { layer, layersHead } from "./layers_actions.js";
import { usageRow, usageSection } from "./panel_parts.js";
import {
  canvasFrame,
  chooseScheme,
  NARROW_WINDOW,
  openUsage,
  openPanelTab,
  openPropsTab,
} from "./workspace_actions.js";

const ACTION = "/view/example/components/action/";

test("desktop: the example's React action renders live edits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${ACTION}?viewport=desktop`);
  // Props edits the row of the selected frame, the component's own one.
  const props = await openPropsTab(page);
  // A row of the variant set shows the edit in its Light and Dark frames on
  // the canvas.
  const rowFrame = (row: string, scheme: "dark" | "light" = "light") =>
    page.frameLocator(
      `${canvasFrame("desktop", scheme)}[data-workspace-variant="${row}"]`,
    );
  const frame = rowFrame("example/components/action");
  const label = props.getByLabel("Label", { exact: true });
  await expect(label).toBeEditable();
  await label.fill("Ready to continue");
  const ready = (shown: FrameLocator) =>
    shown.getByRole("button", { name: "Ready to continue", exact: true });
  await expect(ready(frame)).toBeVisible();
  // The optional radius is set in the saved props, so its field shows.
  await props.locator('[data-prop-control="radius"]').fill("24");
  await expect(ready(frame)).toHaveCSS("border-radius", "24px");
  // A scheme change keeps the edit, and the dark view renders it.
  await chooseScheme(page, "dark");
  const dark = rowFrame("example/components/action", "dark");
  await expect(dark.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(ready(dark)).toHaveCSS("border-radius", "24px");
  await expect(label).toHaveValue("Ready to continue");
});

test("desktop: the example's React action lists the consumers that use it, and a row opens one", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${ACTION}?viewport=desktop`);
  await chooseScheme(page, "dark");
  const usage = await openUsage(page);
  for (const name of ["Welcome", "Details", "Toolbar"])
    await expect(usageRow(usage, name).first()).toBeVisible();
  await usage
    .locator('a[href^="/view/example/components/toolbar/default/"]')
    .click();
  await expect(page).toHaveURL(
    /\/view\/example\/components\/toolbar\/default\/\?/u,
  );
  await expect(
    page
      .frameLocator(
        `${canvasFrame("desktop", "dark")}[data-workspace-variant="example/components/toolbar/default"]`,
      )
      .locator(".example-toolbar"),
  ).toHaveCSS("border-radius", "12px");
  // The Detail of the Toolbar's frame counts the Actions that its view nests.
  await openPanelTab(page, "Inspect");
  await layer(page, "Default · Light").click();
  await expect(selectionValue(page, "data-selection-components")).toHaveText(
    "1 in 2 instances",
  );
  // The switch stands in the Browse tab.
  await openPanelTab(page, "Browse");
  const highlight = page.getByRole("switch", {
    name: "Highlight components",
    exact: true,
  });
  await highlight.click();
  await expect(highlight).toBeChecked();
});

/**
 * Expect each frame of the Action component to render its desktop view in
 * the frame's own scheme, whatever the Appearance: the canvas and the
 * compact layout show a component's desktop views, Light beside Dark.
 */
async function expectComponentViews(page: Page): Promise<void> {
  await page.goto("/view/example/components/action/?viewport=both");
  const own = '[data-workspace-variant="example/components/action"]';
  for (const scheme of ["light", "dark"] as const)
    await expect(
      page.locator(`${canvasFrame("desktop", scheme)}${own}`),
    ).toBeVisible();
  const light = page.frameLocator(`${canvasFrame("desktop")}${own}`);
  const dark = page.frameLocator(`${canvasFrame("desktop", "dark")}${own}`);
  // The renderer marks the viewport and scheme that each frame uses.
  for (const frame of [light, dark]) {
    await expect(
      frame.getByRole("button", { name: "Continue", exact: true }),
    ).toHaveText("Continue");
    await expect(frame.locator("[data-example-renderer]")).toHaveAttribute(
      "data-example-renderer",
      "desktop",
    );
  }
  await expect(dark.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(light.locator("html")).not.toHaveCSS("color-scheme", "dark");
  await chooseScheme(page, "dark");
  await expect(light.locator("html")).not.toHaveCSS("color-scheme", "dark");
  await expect(dark.locator("html")).toHaveCSS("color-scheme", "dark");
}

test("on the canvas, each frame of a component renders its desktop view in the frame's scheme", async ({
  page,
}) => {
  await expectComponentViews(page);
});

test("below the layout breakpoint, each frame of a component renders its desktop view in the frame's scheme", async ({
  page,
}) => {
  // The compact layout shows the component's whole set until a frame is
  // picked, so the component's own Light and Dark frames show.
  await page.setViewportSize(NARROW_WINDOW);
  await expectComponentViews(page);
});

test("Inspect holds the Layers tree above Selection, which takes the rest of the panel, and folds no section", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(ACTION);
  await openPanelTab(page, "Inspect");
  await expect(layersHead(page)).toContainText("8 frames");
  // The details of a leaf component's frame say that it holds no component.
  await layer(page, "Action · Light").click();
  await expect(selectionValue(page, "data-selection-components")).toHaveText(
    "None",
  );
  const inspect = page.getByRole("tabpanel", { name: "Inspect", exact: true });
  await expect(inspect.locator(".mbk-inspect-fold")).toHaveCount(0);
  const details = page.locator(".mbk-inspect-details");
  await expect(
    details.locator("[data-inspect-section]").first(),
  ).toHaveAttribute("data-inspect-section", "selection");
  // The details reach the end of the panel, under the Layers tree.
  const end = async (locator: Locator) => {
    const box = (await locator.boundingBox())!;
    return box.y + box.height;
  };
  await expect
    .poll(async () => Math.abs((await end(inspect)) - (await end(details))))
    .toBeLessThan(2);
});

test("the Browse tab ends with Used by, which shows the use case of a screen and no section for a screen without one", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/view/example/screens/welcome/");
  const usage = await openUsage(page);
  const sections = page.locator(
    '[role="tabpanel"]:not([hidden]) [data-inspect-section]',
  );
  await expect(sections.last()).toHaveAttribute(
    "data-inspect-section",
    "used-by",
  );
  await expect(usage.getByRole("heading")).toHaveText("Used by 1");
  await page.goto("/view/example/screens/workspace-settings/");
  await expect(
    page.locator('[role="tabpanel"]:not([hidden]) [data-inspect-section]'),
  ).not.toHaveCount(0);
  await expect(usageSection(page)).toHaveCount(0);
  await page.goBack();
  await usage.getByRole("link", { name: "Example tour", exact: true }).click();
  await expect(page).toHaveURL(/\/view\/example\/tour\/$/u);
});
