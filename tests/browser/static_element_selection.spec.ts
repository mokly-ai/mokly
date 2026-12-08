/**
 * Element selection in a static build, under the element selection
 * contract: the shell reads the element maps that the build writes, so in
 * Inspect on the copied example's Welcome screen a second click on the
 * Toolbar's primary Action selects the Action's link, which the canvas and
 * the Selection section show. `canvas_element_selection.spec.ts` holds the
 * rest of the journey in Serve.
 */

import { expect } from "@playwright/test";

import {
  drawnSelection,
  expectElementDetails,
  LINK_PADDING,
  openWelcome,
  primaryAction,
  selection,
  selectionValue,
} from "./canvas_selection_actions.js";
import { test } from "./static_test.js";

test("in a static build a second click in Inspect selects an element of the Action, from the build's element maps", async ({
  page,
}) => {
  await openWelcome(page);
  const action = primaryAction(page);
  await action.click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expectElementDetails(page);
  await action.click({ position: LINK_PADDING });
  await expect(drawnSelection(page, "a.firna-view")).toBeVisible();
  await expect(
    selection(page).getByRole("button", {
      name: "Action · primary",
      exact: true,
    }),
  ).toBeVisible();
  await expect(selectionValue(page, "data-element-tag")).toHaveText("a");
});
