import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import { anyDrawnSelection } from "./canvas_selection_actions.js";
import { openPanelSheet, openPanelTab } from "./panel_actions.js";
import {
  barBottom,
  dragCanvasDown,
  expectCompactSheet,
  expectMarksAboveSheet,
  expectMarksUnderSheet,
  expectOwnTopAtBar,
  marks,
} from "./sheet_pan_actions.js";
import { chooseOwnExample, openVariant } from "./workspace_actions.js";

test.use({ viewport: { width: 390, height: 844 } });

test("a saved variant's row in the expanded Browse sheet lowers the sheet and keeps the frame clear of the entry bar", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/disabled/");
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Disabled · Light selected, \d+ by \d+$/u,
  );
  await openPanelTab(page, "Browse");
  await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(
    page.getByRole("button", { name: "Make panel compact" }),
  ).toBeVisible();
  await openVariant(page, "Secondary");
  await expect(page).toHaveURL(/\/components\/action\/secondary\/$/u);
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Secondary · Light selected, \d+ by \d+$/u,
  );
  await expect(
    page.getByRole("button", { name: "Expand panel" }),
  ).toBeVisible();
  await expectCompactSheet(page);
  expect((await marks(page)).top).toBeGreaterThanOrEqual(
    (await barBottom(page)) - 0.05,
  );
});

test("the row of the saved variant that shows pans its selected frame above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/disabled/");
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Disabled · Light selected, \d+ by \d+$/u,
  );
  await openPanelTab(page, "Browse");
  // Move the frame down under the open sheet, from the strip above it.
  await dragCanvasDown(page, 200);
  await expectMarksUnderSheet(page);
  // The row links the page that shows, so no route installs after it.
  await openVariant(page, "Disabled");
  await expectMarksAboveSheet(page);
});

test("another saved variant's row on a shorter phone pans its frame's label to the entry bar", async ({
  page,
}) => {
  // At 390 x 560 the strip holds less than a selected frame of the set
  // with its label and its size tag.
  await page.setViewportSize({ width: 390, height: 560 });
  await page.goto("/view/example/components/action/disabled/");
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Disabled · Light selected, \d+ by \d+$/u,
  );
  await openPanelTab(page, "Browse");
  await openVariant(page, "Secondary");
  await expect(page).toHaveURL(/\/components\/action\/secondary\/$/u);
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Secondary · Light selected, \d+ by \d+$/u,
  );
  await expectOwnTopAtBar(page);
  expect((await marks(page)).bottom).toBeGreaterThan(
    await expectCompactSheet(page),
  );
});

test("another saved variant's row in the open sheet shows its frame at the size of a direct load", async ({
  page,
}) => {
  const secondary = async () => {
    // The measured width has at most three digits, and the width that the
    // frame holds before its measurement has four.
    await expect(anyDrawnSelection(page)).toHaveAccessibleName(
      /^Secondary · Light selected, \d{1,3} by \d+$/u,
    );
    const box = await anyDrawnSelection(page).boundingBox();
    return box && { height: box.height, width: box.width };
  };
  await page.goto("/view/example/components/action/secondary/");
  const direct = await secondary();
  await page.goto("/view/example/components/action/disabled/");
  await openPanelTab(page, "Browse");
  await openVariant(page, "Secondary");
  await expect(page).toHaveURL(/\/components\/action\/secondary\/$/u);
  await expect.poll(secondary).toEqual(direct);
});

test("the dock opens the Browse sheet over a selected frame and pans it above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/disabled/");
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Disabled · Light selected, \d+ by \d+$/u,
  );
  // Move the frame down, under the place of the sheet.
  await dragCanvasDown(page, 300);
  // The dock's control names the panel's tab, Browse, and its press opens
  // the sheet.
  await openPanelSheet(page);
  await expectMarksAboveSheet(page);
});

test("the set's own example row in the Browse sheet pans its frame above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/");
  await openPanelTab(page, "Browse");
  await chooseOwnExample(page, "Action");
  await expect(anyDrawnSelection(page)).toHaveAccessibleName(
    /^Action · Light selected, \d+ by \d+$/u,
  );
  // Move the frame down under the open sheet, and choose it again.
  await dragCanvasDown(page, 200);
  await expectMarksUnderSheet(page);
  await chooseOwnExample(page, "Action");
  await expectMarksAboveSheet(page);
});
