/**
 * Element selection on the canvas, under the element selection contract, on
 * the example's Welcome screen in Serve. In Inspect the first click on the
 * Toolbar's primary Action selects the Action, and a second click selects
 * the element under the pointer, which the canvas, the frame's label and
 * the Selection section show; the chip of its holding component selects the
 * Action again, and a click outside every component selects its element at
 * once. The hover outline shows what a click at the pointer selects, and the
 * compact layout's pill names a selected element.
 * `canvas_element_escape.spec.ts` holds Escape and the active frame, and
 * `static_element_selection.spec.ts` and `viewer_element_selection.spec.ts`
 * the other deliveries.
 */

import { expect } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  clickToolbar,
  drawnSelection,
  expectElementDetails,
  LINK_PADDING,
  openWelcome,
  primaryAction,
  selection,
  selectionValue,
  toolbar,
  WELCOME,
} from "./canvas_selection_actions.js";
import {
  canvasFrame,
  closeOpenSheet,
  openPanelTab,
  viewportFrame,
} from "./workspace_actions.js";

test("in Inspect a second click on an Action selects its element, which the canvas, the frame's label and Selection show, and the Action's chip selects the Action again", async ({
  page,
}) => {
  await openWelcome(page);
  const action = primaryAction(page);
  // The first click selects the innermost component under the pointer, and
  // an element click waits for the frame's first list of its layers.
  await action.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expectElementDetails(page);
  // A click inside the selected Action selects the element under the
  // pointer: the link, in its padding.
  await action.click({ position: LINK_PADDING });
  const element = drawnSelection(page, "a.firna-view");
  await expect(element).toBeVisible();
  await expect(element.locator(".mbk-canvas-selection-name")).toHaveText(
    "a.firna-view",
  );
  await expect(drawnSelection(page, "Action")).toHaveCount(0);
  await expect(
    page
      .locator(".mbk-canvas-frame[data-selected]")
      .locator(canvasFrame("mobile")),
  ).toHaveCount(1);
  // Selection names the holding component's instance in a chip that selects
  // it, and the frame, and gives the element's tag, classes and size, which
  // the canvas's tag reads too.
  const chip = selection(page).getByRole("button", {
    name: "Action · primary",
    exact: true,
  });
  await expect(chip).toBeVisible();
  await expect(selection(page).getByRole("heading")).toHaveText(
    "Action · primary",
  );
  await expect(selection(page).locator("[data-selection-frame]")).toHaveText(
    "Mobile · Light",
  );
  await expect(selectionValue(page, "data-element-tag")).toHaveText("a");
  await expect(selectionValue(page, "data-element-classes")).toHaveText(
    "firna-view",
  );
  const size = selectionValue(page, "data-selection-size");
  await expect(size).toHaveText(/^\d+ × \d+$/u);
  const [width, height] = (await size.textContent())!.split(" × ");
  await expect(
    page.getByRole("img", {
      name: `a.firna-view selected, ${width} by ${height}`,
      exact: true,
    }),
  ).toBeVisible();

  // The chip selects the Action that holds the link.
  await chip.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expect(element).toHaveCount(0);
  await expect(
    selection(page).getByRole("link", { name: "Action", exact: true }),
  ).toBeVisible();
  await expect(
    selection(page).getByLabel("Label", { exact: true }),
  ).toHaveValue("Browse details");

  // A click outside every component selects the element under the pointer
  // at once, and its chip names the entry that it belongs to.
  await page
    .frameLocator(canvasFrame("mobile"))
    .getByRole("heading", { name: "Welcome to Mokly" })
    .click();
  await expect(drawnSelection(page, "h1")).toBeVisible();
  await expect(selection(page).getByRole("heading")).toHaveText("Welcome");
  await expect(selection(page).locator("[data-selection-frame]")).toHaveText(
    "Mobile · Light",
  );
  await expect(selectionValue(page, "data-element-tag")).toHaveText("h1");
});

test("the hover outline names what a click at the pointer selects: an Action inside the selected Toolbar, and the element under the pointer inside the selected Action", async ({
  page,
}) => {
  await openWelcome(page);
  await clickToolbar(page);
  await expect(toolbar(page)).toBeVisible();
  const action = primaryAction(page);
  // The outline is hidden from assistive technology, so its mark, which
  // names the kind of what a click selects, finds it.
  const outline = (kind: "element" | "instance") =>
    page.locator(`[data-canvas-hover="${kind}"]`);
  await action.hover();
  await expect(outline("instance")).toHaveText("Action");
  await action.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expectElementDetails(page);
  await action.hover({ position: LINK_PADDING });
  await expect(outline("element")).toHaveText("a.firna-view");
});

test("the compact layout's pill names a selected element, the word in, its holding component and its padding", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WELCOME);
  const frame = viewportFrame("mobile");
  await expect(page.locator(frame)).toHaveAttribute(
    "data-mokly-frame-state",
    "ready",
  );
  // A tap selects in Inspect, which the panel's sheet selects; Selection
  // stays in the closed sheet.
  await openPanelTab(page, "Inspect");
  await closeOpenSheet(page);
  const action = primaryAction(page, frame);
  await action.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expectElementDetails(page);
  await action.click({ position: LINK_PADDING });
  await expect(
    page.getByRole("button", {
      name: "a.firna-view in Action padding 16",
      exact: true,
    }),
  ).toBeVisible();
});
