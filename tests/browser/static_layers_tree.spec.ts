/**
 * Inspect's Layers tree in a static build, under the Layers tree contract:
 * the shell reads the element maps that the build writes, so on the copied
 * example's Welcome screen the tree lists the element rows, and a press on
 * an element row selects the element, which the canvas and Selection show.
 * `layers_tree.spec.ts` holds the rest of the journey in Serve.
 */

import { expect } from "@playwright/test";

import {
  drawnSelection,
  expectElementDetails,
  openWelcome,
  selectionValue,
} from "./canvas_selection_actions.js";
import { chooseLayer, layersHead } from "./layers_actions.js";
import { test } from "./static_test.js";

test("in a static build a press on an element row selects the element, from the build's element maps", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  await expect(layersHead(page)).toContainText("4 instances · 2 components");
  await chooseLayer(page, "h2", ["Toolbar · toolbar"]);
  await expect(drawnSelection(page, "h2")).toBeVisible();
  await expect(selectionValue(page, "data-element-tag")).toHaveText("h2");
});
