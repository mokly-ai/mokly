/**
 * The frame rows of Inspect's Layers tree and the icon tabs of its Selection
 * on the example's Welcome screen in Serve, under the Layers tree and the
 * inspector contracts: the tree lists the frames that the canvas shows, a
 * press on a frame row selects the frame, Detail gives its facts, and Props
 * edits the page on each shown frame. Props is off for an element, and the
 * chosen tab stays between selections. `component_instance_edits.spec.ts`
 * edits the props of a component on the page.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  expectElementDetails,
  openWelcome,
  selection,
  selectionValue,
  WELCOME,
} from "./canvas_selection_actions.js";
import {
  chooseLayer,
  expectMarkedLayer,
  layer,
  layersHead,
  layersTree,
} from "./layers_actions.js";
import {
  canvasFrame,
  openPanelTab,
  openPropsTab,
  setFrames,
} from "./workspace_actions.js";

/** The page of the example's Action component, which draws a variant set. */
const ACTION = "/view/example/components/action/";

/** The heading that Welcome shows with its Empty workspace prop on. */
const EMPTY = "Create your first workspace";

const frameRows = (page: Page) =>
  layersTree(page).getByRole("treeitem", { level: 1 });

const propsTab = (page: Page) =>
  page.getByRole("tab", { name: "Props", exact: true });

test("a frame row selects its frame, Props edits the page on each shown frame, and a hidden frame loses its row", async ({
  page,
}) => {
  await openWelcome(page);
  await expect(frameRows(page)).toHaveText([
    "Desktop · Light",
    "Mobile · Light",
    "Desktop · Dark",
    "Mobile · Dark",
  ]);
  await layer(page, "Mobile · Dark").click();
  await expectMarkedLayer(page, "Mobile · Dark");
  await expect(
    page.getByRole("img", { name: /^Mobile · Dark selected, \d+ by \d+$/u }),
  ).toBeVisible();
  // The frame that stood open keeps its rows, so no row moved.
  await expect(layer(page, "Desktop · Light")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(selection(page)).toContainText("Welcome");
  await expect(selectionValue(page, "data-selection-components")).toHaveText(
    "2 in 4 instances",
  );

  const props = await openPropsTab(page);
  const empty = props.getByRole("checkbox").first();
  await expect(empty).toBeEnabled();
  await empty.check();
  for (const viewport of ["desktop", "mobile"] as const)
    for (const scheme of ["light", "dark"] as const)
      await expect(
        page
          .frameLocator(canvasFrame(viewport, scheme))
          .getByRole("heading", { name: EMPTY }),
      ).toBeVisible();
  // The edit replaced each frame's document, and the frame stays selected.
  await expectMarkedLayer(page, "Mobile · Dark Edited");

  await openPanelTab(page, "Browse");
  await setFrames(page, { dark: false });
  await openPanelTab(page, "Inspect");
  await expect(layersHead(page)).toHaveText("Layers 2 frames");
  await expect(frameRows(page)).toHaveText([
    "Desktop · Light",
    "Mobile · Light",
  ]);
});

test("Props shows a component's props with the values that the page gives, is off for an element, and stays chosen for the next component", async ({
  page,
}) => {
  await openWelcome(page);
  await expectElementDetails(page);
  await expect(propsTab(page)).toHaveCount(0);
  await chooseLayer(page, "Action · details");
  const detail = page.getByRole("tab", { name: "Detail", exact: true });
  await expect(detail).toHaveAttribute("aria-selected", "true");
  await detail.focus();
  await page.keyboard.press("ArrowRight");
  await expect(propsTab(page)).toBeFocused();
  const props = page.getByRole("tabpanel", { name: "Props", exact: true });
  await expect(props.getByRole("textbox", { name: "Label" })).toHaveValue(
    "View details",
  );

  await chooseLayer(page, "nav");
  await expect(propsTab(page)).toBeDisabled();
  await expect(detail).toHaveAttribute("aria-selected", "true");
  await expect(selectionValue(page, "data-element-tag")).toHaveText("nav");

  await chooseLayer(page, "Toolbar · toolbar");
  await expect(propsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(props.getByRole("textbox", { name: "Title" })).toHaveValue(
    "Workspace actions",
  );
});

test("on a phone the Layers tree lists the one shown frame, whose props the sheet edits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WELCOME);
  await openPanelTab(page, "Inspect");
  await expect(layersHead(page)).toHaveText("Layers 1 frame");
  await expect(frameRows(page)).toHaveText(["Mobile · Light"]);
  const props = await openPropsTab(page);
  await expectMarkedLayer(page, "Mobile · Light");
  await props.getByRole("checkbox").first().check();
  await expect(
    page
      .frameLocator(canvasFrame("mobile"))
      .getByRole("heading", { name: EMPTY }),
  ).toBeVisible();
});

test("on a phone in Light a Dark frame row of a variant set opens its variant on the Dark frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(ACTION);
  await openPanelTab(page, "Inspect");
  // The whole set shows until a selection picks a frame.
  await expect(layer(page, "Disabled · Light")).toBeVisible();
  await layer(page, "Disabled · Dark").click();
  await expect(page).toHaveURL(/\/components\/action\/disabled\//u);
  await expect(frameRows(page)).toHaveText(["Disabled · Dark"]);
  await expectMarkedLayer(page, "Disabled · Dark");
});

for (const scheme of ["Light", "Dark"])
  test(`on a phone the ${scheme} frame row of a component's own example, pressed on a saved variant's page, opens the set on that frame`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${ACTION}disabled/`);
    await openPanelTab(page, "Inspect");
    await expectMarkedLayer(page, "Disabled · Light");
    // With the sheet closed, a tap on the empty canvas under the frame clears
    // the selection, so the whole set shows.
    await page.getByRole("button", { name: "Close panel" }).click();
    await expect(layersTree(page)).toBeHidden();
    const shown = (await page.locator(".mbk-canvas-section").boundingBox())!;
    await page.mouse.click(
      shown.x + shown.width / 2,
      shown.y + shown.height + 24,
    );
    await expect(page.getByRole("combobox", { name: "Frame" })).toHaveCount(0);
    await openPanelTab(page, "Inspect");
    await layer(page, `Action · ${scheme}`).click();
    await expect(page).toHaveURL(/\/components\/action\/$/u);
    await expect(frameRows(page)).toHaveText([`Action · ${scheme}`]);
    await expectMarkedLayer(page, `Action · ${scheme}`);
  });

test("the whole separator takes the pointer while a frame is selected", async ({
  page,
}) => {
  await openWelcome(page);
  await layer(page, "Mobile · Dark").click();
  await expect(propsTab(page)).toBeVisible();
  const separator = page.getByRole("separator", { name: "Resize Layers" });
  const before = Number(await separator.getAttribute("aria-valuenow"));
  const grip = (await separator.boundingBox())!;
  // The lowest pixel stands over the strip of Selection.
  const start = { x: grip.x + 40, y: grip.y + grip.height - 0.5 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 80, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await separator.getAttribute("aria-valuenow")))
    .toBeGreaterThan(before);
});
