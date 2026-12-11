/**
 * The example's React components in the shell on the example Serve host,
 * under the component explorer and controls contracts: live edits through
 * the sidecar with their Usage consumers, each view's actual render context,
 * and Inspect's folded sections.
 */

import { expect, type FrameLocator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { layersHead } from "./layers_actions.js";
import { showProps } from "./live_props.js";
import {
  canvasFrame,
  chooseScheme,
  NARROW_WINDOW,
  openInspectFold,
  openPanelTab,
} from "./workspace_actions.js";

const ACTION = "/view/example/components/action/";

test("desktop: the example's React action renders live edits and lists its Usage consumers", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${ACTION}?viewport=desktop`);
  // Props edits the row of the selected frame, the component's own one.
  const props = await showProps(page);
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

  const usage = await openInspectFold(page, "usage");
  for (const name of ["Welcome", "Details", "Toolbar"])
    await expect(
      usage.getByRole("link", { name, exact: true }).first(),
    ).toBeVisible();
  await usage
    .locator('a[href^="/view/example/components/toolbar/default/"]')
    .click();
  await expect(page).toHaveURL(
    /\/view\/example\/components\/toolbar\/default\/\?/u,
  );
  await expect(
    rowFrame("example/components/toolbar/default", "dark").locator(
      ".example-toolbar",
    ),
  ).toHaveCSS("border-radius", "12px");
  // The Layers tree counts the Actions that the Toolbar's view nests.
  await openPanelTab(page, "Inspect");
  await expect(layersHead(page)).toContainText("2 instances · 1 component");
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

test("Inspect holds the Layers tree above Selection and folds Props and Usage", async ({
  page,
}) => {
  // A leaf component's tree says that its view uses no registered
  // component, and Inspect folds only Props and Usage.
  await page.goto(ACTION);
  await openPanelTab(page, "Inspect");
  await expect(layersHead(page)).toContainText(
    "No registered components are used in this view.",
  );
  const folds = page.locator(".mbk-inspect-fold > summary");
  await expect(folds).toHaveText([/^Props\b/u, /^Usage\b/u]);
  const usage = page.locator('[data-inspect-section="usage"]');
  await expect(usage).not.toHaveAttribute("open", "");
  await usage.locator(":scope > summary").click();
  await expect(usage).toHaveAttribute("open", "");
  await expect(usage.locator("[data-usage-section]").first()).toBeVisible();
  await usage.locator(":scope > summary").click();
  await expect(usage).not.toHaveAttribute("open", "");
});
