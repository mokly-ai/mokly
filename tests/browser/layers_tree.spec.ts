/**
 * Inspect's Layers tree on the example's Welcome screen in Serve, under the
 * Layers tree contract: the tree lists each frame that the canvas
 * draws and opens the first one, a frame row selects its frame, whose props
 * the Props tab edits on every frame, a canvas click marks its row on the opened path, a press on
 * an element row selects the element, which the canvas and Selection show,
 * the row under the pointer outlines its layer on the canvas, and the keys
 * move and select. The tree starts at the height of its rows, up to one half
 * of Inspect's height, the separator then sets its share, whatever its rows,
 * and a standalone shell keeps the reader's split for its origin until a
 * double click forgets it. On a
 * phone, the Inspect sheet draws no separator, and its tree takes up to two
 * fifths of the sheet's body at each sheet height, also with a share kept
 * from a wide window. `static_layers_tree.spec.ts` and
 * `viewer_layers_tree.spec.ts` hold the other deliveries.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  clickToolbar,
  drawnSelection,
  expectElementDetails,
  openWelcome,
  selectionValue,
} from "./canvas_selection_actions.js";
import { layer, layersHead, layersTree } from "./layers_actions.js";
import { canvasFrame, openPanelTab } from "./workspace_actions.js";

/** The separator between the Layers tree and the details. */
const separator = (page: Page) =>
  page.getByRole("separator", { name: "Resize Layers" });

/** The share of Inspect's height that the separator gives the tree, in percent. */
const share = async (page: Page) =>
  Number(await separator(page).getAttribute("aria-valuenow"));

test("a canvas click marks its row on the opened path, a row press selects an element, and the row under the pointer outlines its layer", async ({
  page,
}) => {
  await openWelcome(page);
  await expect(layersHead(page)).toHaveText("Layers 4 frames");
  await expect(layer(page, "Desktop · Light")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expectElementDetails(page);
  await clickToolbar(page, canvasFrame("desktop"));
  const toolbar = layer(page, "Toolbar · toolbar");
  await expect(toolbar).toHaveAttribute("aria-selected", "true");
  await expect(toolbar).toHaveAttribute("aria-expanded", "true");
  // The selection opens its own row, so the Toolbar's heading shows.
  await layer(page, "h2").click();
  await expect(drawnSelection(page, "h2")).toBeVisible();
  await expect(selectionValue(page, "data-element-tag")).toHaveText("h2");
  await expect(layer(page, "h2")).toHaveAttribute("aria-selected", "true");
  // The pointer still rests on the pressed row, which keeps the selected
  // fill, not the hover fill.
  const selectedFill = await layer(page, "h2").evaluate((row) => {
    const probe = row.ownerDocument.createElement("span");
    probe.style.backgroundColor = "var(--cv-signal-soft)";
    row.append(probe);
    const fill = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return fill;
  });
  await expect(layer(page, "h2")).toHaveCSS("background-color", selectedFill);
  // The outline is hidden from assistive technology, so its mark, which
  // names the kind of what it shows, finds it.
  await toolbar.hover();
  await expect(page.locator('[data-canvas-hover="instance"]')).toHaveText(
    "Toolbar",
  );
  await page.mouse.move(0, 0);
  await expect(page.locator("[data-canvas-hover]")).toHaveCount(0);
});

test("Down moves the tree's one tab stop to the next row, and Enter selects that row's layer", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  await clickToolbar(page, canvasFrame("desktop"));
  const toolbar = layer(page, "Toolbar · toolbar");
  await expect(toolbar).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Inspect", exact: true }).focus();
  // Tab leaves the tab strip for the tree's one tab stop, the selection's row.
  await page.keyboard.press("Tab");
  await expect(toolbar).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const section = layer(page, "section.example-toolbar");
  await expect(section).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(section).toHaveAttribute("aria-selected", "true");
  await expect(drawnSelection(page, "section.example-toolbar")).toBeVisible();
});

test("the tree starts at the height of its rows and then takes the reader's share, the separator moves by drag and by key, a standalone shell keeps the split across a reload, and a double click restores the start", async ({
  page,
}) => {
  await openWelcome(page);
  await expect(layersTree(page)).toBeVisible();
  await expectElementDetails(page);
  // A window whose half holds every open row.
  await page.setViewportSize({ width: 1440, height: 1200 });
  // The tree ends with its last row, before one half of Inspect's height.
  await expect.poll(() => share(page)).toBeLessThan(50);
  const tree = page.getByRole("region", { name: "Layers" });
  const region = page.locator(".mbk-layers-scroll");
  const before = (await tree.boundingBox())!.height;
  const fitted = await share(page);
  expect(
    await region.evaluate((rows) => rows.scrollHeight - rows.clientHeight),
  ).toBe(0);
  await separator(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => share(page)).toBeGreaterThan(fitted);
  const stepped = await share(page);
  // A drag down by 120px lengthens the tree by as much, past its rows.
  const grip = (await separator(page).boundingBox())!;
  const start = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 120, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => share(page)).toBeGreaterThan(stepped + 10);
  const kept = await share(page);
  const height = (await tree.boundingBox())!.height;
  expect(Math.abs(before + 16 + 120 - height)).toBeLessThan(1);
  const rows = (await region.boundingBox())!;
  expect(rows.height).toBeLessThan(height - 120);
  await page.reload();
  await openPanelTab(page, "Inspect");
  await expect.poll(() => share(page)).toBe(kept);
  await separator(page).dblclick();
  await expect.poll(() => share(page)).toBe(fitted);
  await page.reload();
  await openPanelTab(page, "Inspect");
  await expect.poll(() => share(page)).toBe(fitted);
});

/**
 * The height of the Layers tree as a share of the right panel's body, the
 * sheet's body below its tabs, and whether its rows overflow their region.
 */
async function treeInSheet(page: Page) {
  const body = await page
    .locator('[data-floating-panel="right"] > .mbk-float-body')
    .boundingBox();
  const tree = await page.getByRole("region", { name: "Layers" }).boundingBox();
  const overflows = await page
    .locator(".mbk-layers-scroll")
    .evaluate((rows) => rows.scrollHeight > rows.clientHeight);
  return { body: body!.height, share: tree!.height / body!.height, overflows };
}

test("the phone's Inspect sheet draws no separator, and its tree takes up to two fifths of the sheet's body at each height, also with a share kept from a wide window", async ({
  page,
}) => {
  await openWelcome(page);
  await expect(layersTree(page)).toBeVisible();
  await separator(page).focus();
  await page.keyboard.press("End");
  await expect.poll(() => share(page)).toBeGreaterThan(80);
  await page.setViewportSize({ width: 390, height: 844 });
  await openPanelTab(page, "Inspect");
  await expect(layersTree(page)).toBeVisible();
  await expect(separator(page)).toHaveCount(0);
  // The tree is taller than its cap, so the cap sets its height.
  await expect
    .poll(async () => {
      const { overflows, share } = await treeInSheet(page);
      return overflows && share > 0.39 && share <= 0.401;
    })
    .toBe(true);
  const compact = (await treeInSheet(page)).body;
  await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(
    page.getByRole("button", { name: "Make panel compact" }),
  ).toBeVisible();
  await expect
    .poll(async () => {
      const { body, overflows, share } = await treeInSheet(page);
      return (
        body > compact + 100 && overflows && share > 0.39 && share <= 0.401
      );
    })
    .toBe(true);
  await expect(separator(page)).toHaveCount(0);
});
