/**
 * Inspect's Layers tree in an embedded viewer whose frames are cross-origin
 * and talk to it through `postMessageAdapter`, under the Layers tree
 * contract. Once a frame lists its layers over messages, the tree lists the
 * element rows, and a press on an element row selects the
 * element. The embedded viewer keeps the reader's split while it stays
 * mounted and stores nothing for the host's origin. The harness's selection
 * shows the Mobile frames of the fixture's Home screen.
 */

import { expect, type Locator } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  expectElementDetails,
  selectionValue,
} from "./canvas_selection_actions.js";
import { chooseLayer, layersHead } from "./layers_actions.js";
import type {} from "./viewer_harness.js";

let fixture: Awaited<ReturnType<typeof viewerFixture>>;
test.beforeAll(async () => {
  fixture = await viewerFixture();
});
test.afterAll(async () => {
  await fixture?.close();
});
test.beforeEach(async ({ page }) => {
  await page.goto(fixture.host.url);
  await page.waitForFunction(() => Boolean(window.viewerHarness));
  await page.evaluate(() => window.viewerHarness.start("one", { cross: true }));
});

/** The share of Inspect's height that the separator gives the tree, in percent. */
const share = async (viewer: Locator) =>
  Number(
    await viewer
      .getByRole("separator", { name: "Resize Layers" })
      .getAttribute("aria-valuenow"),
  );

test("once a cross-origin frame lists its layers, a press on an element row selects the element", async ({
  page,
}) => {
  const viewer = page.locator("#one");
  await viewer.getByRole("tab", { name: "Inspect", exact: true }).click();
  await expectElementDetails(viewer);
  await expect(layersHead(viewer)).toHaveText("Layers 2 frames");
  await chooseLayer(viewer, "button", ["Action · action"]);
  await expect(
    viewer.getByRole("img", {
      name: "button selected, 160 by 40",
      exact: true,
    }),
  ).toBeVisible();
  await expect(selectionValue(viewer, "data-element-tag")).toHaveText("button");
});

test("the embedded viewer keeps the reader's split while it stays mounted, and stores none for the host's origin", async ({
  page,
}) => {
  const viewer = page.locator("#one");
  const inspect = viewer.getByRole("tab", { name: "Inspect", exact: true });
  await inspect.click();
  await expectElementDetails(viewer);
  await expect.poll(() => share(viewer)).toBeLessThan(50);
  const start = await share(viewer);
  await viewer.getByRole("separator", { name: "Resize Layers" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => share(viewer)).toBeGreaterThan(start);
  const kept = await share(viewer);
  await viewer.getByRole("tab", { name: "Browse", exact: true }).click();
  await inspect.click();
  await expect.poll(() => share(viewer)).toBe(kept);
  // A test starts with empty storage, and nothing of the host page writes
  // to it, so any key here is one that the viewer stored.
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});
