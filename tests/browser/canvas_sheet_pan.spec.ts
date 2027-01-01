import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { anyDrawnSelection } from "./canvas_selection_actions.js";
import { chooseLayer, expectMarkedRowRoom } from "./layers_actions.js";
import { openUsage, openPanelTab, revealInPanel } from "./panel_actions.js";
import { usageRow } from "./panel_parts.js";
import {
  barBottom,
  dragCanvasDown,
  expectCompactSheet,
  expectMarksAboveSheet,
  expectOwnTopAtBar,
  highlightLabels,
  marks,
  MEMBERS,
} from "./sheet_pan_actions.js";
import { awaitViewerWork } from "./viewer_work.js";
import { expectFrameTakesInput } from "./workspace_actions.js";

test.use({ viewport: { width: 390, height: 844 } });

test("a Layers row pressed in the expanded Inspect sheet lowers the sheet and pans its instance's marks to 8px above it", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Inspect");
  await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(
    page.getByRole("button", { name: "Make panel compact" }),
  ).toBeVisible();
  await chooseLayer(page, "Workspace member · member", [
    "Workspace panel · workspace-panel",
  ]);
  await expect(
    page.getByRole("button", { name: "Expand panel" }),
  ).toBeVisible();
  await expectMarksAboveSheet(page);
  // The lower sheet keeps the marked row in the tree, with a row of room.
  await expectMarkedRowRoom(page);
});

test("an element row pressed in the expanded Inspect sheet lowers the sheet and pans the element's marks to 8px above it", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Inspect");
  await page.getByRole("button", { name: "Expand panel" }).click();
  await chooseLayer(page, "div.member", [
    "Workspace panel · workspace-panel",
    "Workspace member · member",
  ]);
  await expect(
    page.getByRole("button", { name: "Expand panel" }),
  ).toBeVisible();
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^div\.member selected, \d+ by \d+$/u,
  );
  await expectMarksAboveSheet(page);
  await expectMarkedRowRoom(page);
});

test("the pill opens the sheet over a tapped selection and pans its marks above the sheet", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Inspect");
  await page.getByRole("button", { name: "Close panel" }).click();
  const frame = page.locator('iframe[data-workspace-frame="mobile"]:visible');
  await expectFrameTakesInput(frame);
  await frame.contentFrame().getByText("Priya Nair").click();
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    "Workspace member selected, 316 by 68",
  );
  // The tap selects in place: with no sheet open, the canvas stays.
  const tapped = await marks(page);
  await page.getByRole("button", { name: /^Workspace member/u }).click();
  await expectMarksAboveSheet(page);
  expect((await marks(page)).top).toBeLessThan(tapped.top);
});

test("a Layers row of an instance taller than the strip pans until its name tag meets the entry bar", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Inspect");
  await chooseLayer(page, "Workspace panel · workspace-panel");
  await expectOwnTopAtBar(page);
  // Its lower part stays under the sheet.
  expect((await marks(page)).bottom).toBeGreaterThan(
    await expectCompactSheet(page),
  );
});

test("a tap on the canvas above the open sheet selects in place and does not pan", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Inspect");
  // The Members panel's head stands above the sheet; its marks do not fit
  // the strip, so a pan would bring its name tag to the entry bar.
  const frame = page.locator('iframe[data-workspace-frame="mobile"]:visible');
  await expectFrameTakesInput(frame);
  await frame.contentFrame().getByRole("heading", { name: "Members" }).click();
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Workspace panel selected, \d+ by \d+$/u,
  );
  const tapped = await marks(page);
  expect(tapped.own).toBeGreaterThan((await barBottom(page)) + 100);
  // A pan would run on the next frame; the page then draws the same place
  // twice, once for each frame.
  await awaitViewerWork(page, () =>
    window.holdViewerWork(
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
    ),
  );
  expect((await marks(page)).own).toBe(tapped.own);
});

test("a Used by link in the open Browse sheet pans the instance that its route selects above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/workspace-member/");
  const usage = await openUsage(page);
  await usageRow(usage, "Team members").first().click();
  await expect(page).toHaveURL(
    /\/view\/example\/team\/members\/\?.*instance=/u,
  );
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Workspace member selected, \d+ by \d+$/u,
  );
  await expectMarksAboveSheet(page);
});

test("with Highlight components on, the highlight labels count as marks of the selection", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openPanelTab(page, "Browse");
  const highlight = page.getByRole("switch", {
    name: "Highlight components",
    exact: true,
  });
  await revealInPanel(page, highlight);
  await highlight.click();
  await expect(highlight).toBeChecked();
  await openPanelTab(page, "Inspect");
  // Move the frame down under the open sheet, from the strip above it.
  await dragCanvasDown(page, 200);
  // The Workspace navigation's own marks fit the strip, but with the labels
  // of the members below it they are taller than the strip, so the pan
  // brings its name tag to the entry bar.
  await expect(
    highlightLabels(page).filter({ hasText: "Workspace member" }),
  ).toHaveCount(3);
  await chooseLayer(page, "Workspace navigation · workspace-nav");
  await expectOwnTopAtBar(page);
  expect((await marks(page)).bottom).toBeGreaterThan(
    await expectCompactSheet(page),
  );
});
