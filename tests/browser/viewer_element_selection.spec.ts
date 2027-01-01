/**
 * Element selection in an embedded viewer whose frames are cross-origin and
 * talk to it through `postMessageAdapter`, under the element selection and
 * element host feature contracts. In Inspect, once the frame's first list of
 * its layers over messages settles, a second click on an Action selects its
 * element. A host's element pick draws the hover outline over the element
 * under the pointer, in the Browse tab too, until the pick ends. The host's
 * `onStageSelectionChange` gets the selected element's description. The
 * harness's selection shows the Mobile frames of the fixture's Home screen.
 */

import { expect, type Page } from "@playwright/test";

import { viewerFixture } from "../../packages/viewer/tests/browser_fixture.js";

import { test } from "./browser_test.js";
import {
  drawnSelection,
  expectElementDetails,
  selection,
  selectionValue,
} from "./canvas_selection_actions.js";
import type {} from "./viewer_harness.js";
import { awaitViewerWork } from "./viewer_work.js";
import { canvasFrame, expectFrameTakesInput } from "./workspace_actions.js";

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

/** Home's Mobile · Light frame. */
const frame = (page: Page) => page.locator(`#one ${canvasFrame("mobile")}`);

/** The button of the Action labelled `Visible` on Home's Mobile · Light frame. */
const visible = (page: Page) =>
  frame(page).contentFrame().getByRole("button", { name: "Visible" });

test("in Inspect, once a cross-origin frame lists its layers, a second click on an Action selects its element", async ({
  page,
}) => {
  const viewer = page.locator("#one");
  await viewer.getByRole("tab", { name: "Inspect", exact: true }).click();
  await expectFrameTakesInput(frame(page));
  await visible(page).click();
  await expect(drawnSelection(viewer, "Action")).toBeVisible();
  await expectElementDetails(viewer);
  await visible(page).click();
  await expect(
    viewer.getByRole("img", {
      name: "button selected, 160 by 40",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    selection(viewer).getByRole("button", {
      name: "Action · action",
      exact: true,
    }),
  ).toBeVisible();
  await expect(selectionValue(viewer, "data-element-tag")).toHaveText("button");
});

test("the host's onStageSelectionChange reports the selected element with its description and the names of its screen and component", async ({
  page,
}) => {
  await page.evaluate(() => {
    const host = window.viewerHarness.get("one");
    host.props.onStageSelectionChange = (value) => {
      host.events.push({ name: "stage-selection", value });
    };
    host.render();
  });
  const viewer = page.locator("#one");
  await viewer.getByRole("tab", { name: "Inspect", exact: true }).click();
  await expectFrameTakesInput(frame(page));
  await visible(page).click();
  await expectElementDetails(viewer);
  await visible(page).click();
  await expect(selectionValue(viewer, "data-element-tag")).toHaveText("button");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === "stage-selection")
            ?.value,
      ),
    )
    .toMatchObject({
      frame: { viewport: "mobile", colorScheme: "light" },
      element: {
        viewport: "mobile",
        colorScheme: "light",
        owner: { kind: "instance", copy: 0 },
        tag: "button",
        text: expect.any(Number),
      },
      names: { component: { title: "Action" } },
    });
});

test("a host's element pick draws the hover outline over the element under the pointer in the Browse tab, until the pick ends", async ({
  page,
}) => {
  const viewer = page.locator("#one");
  await expect(
    viewer.getByRole("tab", { name: "Browse", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await awaitViewerWork(page, () =>
    window.holdViewerWork(
      window.viewerHarness.get("one").ref.current.startPick("element"),
    ),
  );
  const button = visible(page);
  await button.hover();
  // The outline is hidden from assistive technology, so its mark, which
  // names the kind of what it shows, finds it.
  const outline = viewer.locator('[data-canvas-hover="element"]');
  await expect(outline).toHaveText("button");
  // The outline stands on the element's box, which the canvas draws at its
  // zoom.
  await expect
    .poll(async () => {
      const [drawn, element] = await Promise.all([
        outline.boundingBox(),
        button.boundingBox(),
      ]);
      return Math.max(
        ...(["x", "y", "width", "height"] as const).map((side) =>
          Math.abs(drawn![side] - element![side]),
        ),
      );
    })
    .toBeLessThanOrEqual(1);
  // Escape ends the pick, and with it the outline: the Browse tab draws
  // no outline of its own.
  await page.keyboard.press("Escape");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.viewerHarness
            .get("one")
            .events.findLast((event) => event.name === "pick-end")?.value,
      ),
    )
    .toEqual({ reason: "escape" });
  await expect(viewer.locator("[data-canvas-hover]")).toHaveCount(0);
});
