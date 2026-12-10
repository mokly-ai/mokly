import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { designDocumentFixture } from "./component_design_fixture.js";
import { unexpectedDesignScripts } from "./design_fixture.js";
import { documentFavicon } from "./document_error_allowance.js";
import { canvasFrame } from "./workspace_actions.js";

/** One fold of a Canvas artboard's Inspect panel. */
function fold(page: Page, section: string) {
  return page.locator(`[data-cv-section="${section}"]`);
}

/**
 * Inspect of a leaf component's chosen variant and of a component with
 * nested components, each with a frame of its set selected.
 */
const COMPONENTS = {
  leaf: "design/canvas/props/editing",
  nested: ["design/canvas/stage/component-set/toolbar-primary"],
} as const;

/** The component rows of a Canvas artboard's Layers tree. */
function componentRows(page: Page) {
  return page.locator('.mbk-layers .mbk-layer[data-layer-kind="component"]');
}

/** Unchanged entries, also with temporary edits, which offer no comparison. */
const UNCHANGED = [
  "design/canvas/inspect/unchanged",
  "design/canvas/stage/component-set",
  "design/canvas/props/editing/edited",
  "design/canvas/props/editing/unset",
];

/** Run the same assertions against each catalogue delivery. */
export function registerComponentWorkspace() {
  test.beforeEach(({ allowBrowserError, baseURL }) => {
    documentFavicon(allowBrowserError, baseURL!);
  });
  const { designDocumentUrl } = designDocumentFixture();

  for (const viewport of ["desktop", "mobile"] as const) {
    test.describe(`${viewport} component workspace`, () => {
      test.use({
        viewport:
          viewport === "desktop"
            ? { width: 1440, height: 1000 }
            : { width: 390, height: 844 },
      });

      // The folds and the tree read the same on a phone, so the desktop
      // alone checks them.
      if (viewport === "desktop")
        test("the Layers tree distinguishes leaves from nested components", async ({
          page,
        }) => {
          const { leaf, nested } = COMPONENTS;
          await page.goto(designDocumentUrl(leaf, "desktop"));
          await expect(fold(page, "props"), leaf).toHaveCount(1);
          await expect(componentRows(page), leaf).toHaveCount(0);
          for (const route of nested) {
            await page.goto(designDocumentUrl(route, "desktop"));
            await expect(componentRows(page), route).toContainText([
              "Action",
              "Action",
            ]);
          }
          // A screen without registered components says so in the head of
          // its Layers tree.
          await page.goto(
            designDocumentUrl(
              "design/canvas/elements/outside/invoice",
              "desktop",
            ),
          );
          await expect(page.locator(".mbk-layers-head")).toContainText(
            "No registered components are used in this view.",
          );
          await expect(componentRows(page)).toHaveCount(0);
        });

      // The tabs and the modes read the same on a phone, and the entry-bar
      // status is checked by the entry badges of the evidence cases.
      if (viewport === "desktop")
        test("unchanged examples omit comparison modes including temporary edits", async ({
          page,
        }) => {
          const modes = page.getByRole("list", { name: "Comparison mode" });
          for (const route of UNCHANGED) {
            await page.goto(designDocumentUrl(route, "desktop"));
            await expect(page.locator(".cv-root"), route).toHaveCount(1);
            // An unchanged entry has no Changes tab and no status.
            await expect(
              page.locator('.cv-ptab[data-tab="changes"]'),
              route,
            ).toHaveCount(0);
            await expect(modes, route).toHaveCount(0);
            await expect(page.locator(".mbk-entry-status"), route).toHaveCount(
              0,
            );
          }
          await page.goto(
            designDocumentUrl(
              "design/canvas/components/compare/current",
              "desktop",
            ),
          );
          await expect(modes).toBeVisible();
          await expect(
            page.locator(".cv-canvas .mbk-entry-status:visible"),
          ).toHaveText("Changed");
        });

      test("only Inspect's details scroll, and the tabs, the Layers tree, and the stage stay in place", async ({
        page,
      }) => {
        await page.goto(
          designDocumentUrl("design/canvas/components/usage", viewport),
        );
        const panel = page.getByRole("region", { name: "Panel", exact: true });
        const tabs = panel.locator(".cv-ptabs");
        const layers = panel.locator(".cv-layers");
        const stage = page.locator(".cv-canvas");
        const body = panel.locator(".cv-ins-details");
        const last = fold(page, "usage").locator(
          '[data-usage-section="affected"]',
        );
        // Arrange the details at their top, where the affected screens, the
        // last list of the open Usage under the open Props form, are out of
        // view.
        await body.evaluate((node) => {
          node.scrollTop = 0;
        });
        const before = {
          tabs: await tabs.boundingBox(),
          layers: await layers.boundingBox(),
          stage: await stage.boundingBox(),
        };
        await expect(last).not.toBeInViewport();
        await body.evaluate((node) => {
          node.scrollTop = node.scrollHeight;
        });
        await expect(last).toBeInViewport();
        expect(await tabs.boundingBox()).toEqual(before.tabs);
        expect(await layers.boundingBox()).toEqual(before.layers);
        expect(await stage.boundingBox()).toEqual(before.stage);
        const scroll = await page.evaluate(() => ({
          document: document.documentElement.scrollHeight - innerHeight,
          main: document.querySelector(".mbk-main")!.scrollTop,
        }));
        expect(scroll.document).toBeLessThanOrEqual(1);
        expect(scroll.main).toBe(0);
      });
    });
  }

  test("view controls, folds, and highlighting work inside sandboxed Browse frames", async ({
    page,
  }) => {
    // The viewer's desktop frame lays the artboard out at the frame's own
    // width. Below 900px a Canvas root takes its compact form, which closes
    // the panel, so the page gives the frame the full layout.
    await page.setViewportSize({ width: 1920, height: 1000 });
    await page.goto("/view/design/canvas/overview/");
    // The design screen's Desktop · Light frame on the canvas.
    const frame = page.frameLocator(canvasFrame("desktop"));
    // The Frames filter hides the frames that it turns off.
    const light = frame.locator('[data-cv-frames="light"]');
    const desktop = frame.locator('.cv-frame[data-cv-frame="desktop-light"]');
    await light.uncheck();
    await expect(desktop).toBeHidden();
    await light.check();
    await expect(desktop).toBeVisible();
    // Highlight components masks every frame, and each mask id is unique.
    const toggle = frame.getByRole("switch", { name: "Highlight components" });
    await toggle.check();
    await expect(frame.locator(".mbk-highlight-mask:visible")).toHaveCount(4);
    const ids = await frame
      .locator("mask")
      .evaluateAll((nodes) => nodes.map((node) => node.id));
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(ids.length);
    await toggle.uncheck();
    await expect(frame.locator(".mbk-highlight-mask:visible")).toHaveCount(0);
    await expect(frame.locator(unexpectedDesignScripts())).toHaveCount(0);
    // A native fold of Inspect opens and closes, on Welcome's Inspect.
    await page.goto("/view/design/canvas/inspect/props/");
    const usage = frame.locator('[data-cv-section="usage"]');
    await usage.locator(":scope > summary").click();
    await expect(usage.locator('[data-usage-section="used-by"]')).toBeVisible();
    await usage.locator(":scope > summary").click();
    await expect(usage.locator('[data-usage-section="used-by"]')).toBeHidden();
    await expect(frame.locator(unexpectedDesignScripts())).toHaveCount(0);
  });
}
