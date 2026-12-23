/**
 * Temporary props of a component inside the example's Welcome screen in
 * Serve, under the instance edits contract: Props of a selected component is
 * its form, an edit shows on each shown frame and keeps the selection, the
 * edits of several components add up, Undo takes one prop back, Reset takes
 * one component back, and a failed load of the controls offers Try again.
 */

import { expect, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  drawnSelection,
  openWelcome,
  WELCOME,
} from "./canvas_selection_actions.js";
import { chooseLayer, layersTree, markedLayer } from "./layers_actions.js";
import {
  canvasFrame,
  openPanelTab,
  openPropsTab,
} from "./workspace_actions.js";

/** The detail file that holds the controls of the Action. */
const CONTROLS = /\/entries\/example\/components\/action\.json/u;

const FRAMES = [
  ["desktop", "light"],
  ["mobile", "light"],
  ["desktop", "dark"],
  ["mobile", "dark"],
] as const;

/** The body of Selection's Props tab, after a press on the tab. */
async function propsOf(page: Page) {
  await page.getByRole("tab", { name: "Props", exact: true }).click();
  return page.getByRole("tabpanel", { name: "Props", exact: true });
}

/** Expect a text on each frame of the wide canvas. */
async function expectOnFrames(page: Page, text: string): Promise<void> {
  for (const [viewport, scheme] of FRAMES)
    await expect(
      page
        .frameLocator(canvasFrame(viewport, scheme))
        .getByText(text, { exact: true }),
    ).toBeVisible();
}

/** The rows of the Layers tree that mark an edit. */
const editedRows = (page: Page) =>
  layersTree(page)
    .getByRole("treeitem")
    .filter({ has: page.getByRole("img", { name: "Edited" }) });

test("edits of two components show together on each frame, and Undo and Reset take each back alone", async ({
  page,
}) => {
  await openWelcome(page);
  await chooseLayer(page, "Action · details");
  const props = await propsOf(page);
  const label = props.getByRole("textbox", { name: "Label" });
  await expect(label).toHaveValue("View details");
  await label.fill("Learn more");
  await expectOnFrames(page, "Learn more");
  // The render replaced each frame's document, and the component stays
  // selected, so the reader goes on with the next prop.
  await expect(markedLayer(page)).toContainText("Action");
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await props
    .getByRole("combobox", { name: "Emphasis" })
    .selectOption("Secondary");
  await expect(props.getByText("2 props edited")).toBeVisible();

  await chooseLayer(page, "Toolbar · toolbar");
  await expect(props.getByText("props edited")).toHaveCount(0);
  await props.getByRole("textbox", { name: "Title" }).fill("Quick actions");
  await expectOnFrames(page, "Quick actions");
  await expectOnFrames(page, "Learn more");
  await expect(editedRows(page)).toHaveCount(2);

  await props.getByRole("button", { name: "Reset to toolbar" }).click();
  await expect(props.getByText("Saved props restored.")).toBeVisible();
  await expectOnFrames(page, "Workspace actions");
  await expectOnFrames(page, "Learn more");
  await expect(editedRows(page)).toHaveCount(1);

  await editedRows(page).getByText("Action", { exact: true }).click();
  await props.getByRole("button", { name: "Undo Label" }).click();
  await expect(label).toHaveValue("View details");
  await expect(label).toBeFocused();
  await expectOnFrames(page, "View details");
  await expect(props.getByText("1 prop edited")).toBeVisible();
  await props.getByRole("button", { name: "Undo Emphasis" }).click();
  await expect(editedRows(page)).toHaveCount(0);
  await expect(markedLayer(page)).toContainText("Action");
});

test("on a phone a component's edit shows on the picked frame, and leaves with the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(WELCOME);
  await openPanelTab(page, "Inspect");
  await chooseLayer(page, "Action · details");
  const props = await propsOf(page);
  await props.getByRole("textbox", { name: "Label" }).fill("Learn more");
  const action = page
    .frameLocator(canvasFrame("mobile"))
    .getByText("Learn more", { exact: true });
  await expect(action).toBeVisible();
  await page.reload();
  await expect(
    page
      .frameLocator(canvasFrame("mobile"))
      .getByText("View details", { exact: true }),
  ).toBeVisible();
  await expect(action).toHaveCount(0);
});

test("an invalid value stays in its field, and the frames keep the last rendered props", async ({
  page,
}) => {
  await openWelcome(page);
  await chooseLayer(page, "Action · details");
  const props = await propsOf(page);
  const label = props.getByRole("textbox", { name: "Label" });
  await label.fill("Learn more");
  await expectOnFrames(page, "Learn more");
  await props.getByRole("checkbox", { name: "Set Corner radius" }).check();
  const radius = props.getByRole("spinbutton", { name: "Corner radius" });
  await radius.fill("99");
  await expect(radius).toHaveAttribute("aria-invalid", "true");
  await expect(props.getByRole("alert")).toHaveText(
    "Check the highlighted values. The preview shows the last valid props.",
  );
  await expectOnFrames(page, "Learn more");
});

test("a component on a page without props of its own takes edits, which can remove a component inside it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/view/example/screens/workspace-settings/");
  await openPanelTab(page, "Inspect");
  await chooseLayer(page, "Settings tools · settings");
  const props = await propsOf(page);
  const frame = page.frameLocator(canvasFrame("desktop", "light"));
  await props.getByRole("checkbox", { name: "Set Query" }).check();
  await props.getByRole("textbox", { name: "Query" }).fill("billing");
  await expect(
    frame.getByRole("searchbox", { name: "Search settings" }),
  ).toHaveValue("billing");
  await expect(frame.locator(".example-toolbar")).toBeVisible();
  await props.getByRole("checkbox", { name: "Show toolbar" }).uncheck();
  await expect(frame.locator(".example-toolbar")).toHaveCount(0);
  await expect(layersTree(page)).not.toContainText("Toolbar");
  await expect(markedLayer(page)).toContainText("Settings tools");
  await props.getByRole("button", { name: "Undo Query" }).click();
  await expect(
    props.getByRole("checkbox", { name: "Set Query" }),
  ).toBeFocused();
});

test("a component of an HTML page takes edits in place", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/view/example/team/members/");
  await openPanelTab(page, "Inspect");
  const row = layersTree(page).getByRole("treeitem", {
    name: /workspace-panel/u,
  });
  await row.first().click();
  const props = await propsOf(page);
  const heading = props.locator('[data-prop-control="heading"]');
  await heading.fill("People");
  await expect(
    page
      .frameLocator(canvasFrame("desktop", "light"))
      .getByRole("heading", { name: "People", exact: true }),
  ).toBeVisible();
  await expect(editedRows(page)).toHaveCount(1);
});

test("a Serve without instance edits lists the component's props to read, and still edits the page's own", async ({
  page,
}) => {
  await page.route("**/mokly-viewer/live.json", async (route) => {
    const response = await route.fetch();
    const live = (await response.json()) as { render: object };
    const render = { ...live.render, instances: undefined };
    await route.fulfill({ response, json: { ...live, render } });
  });
  await openWelcome(page);
  const own = await openPropsTab(page);
  await expect(own.getByRole("checkbox").first()).toBeEnabled();
  await chooseLayer(page, "Action · details");
  const props = await propsOf(page);
  await expect(props).toContainText('"View details"');
  await expect(props.locator("input, textarea, select")).toHaveCount(0);
});

test("a component whose controls fail to load offers Try again, and the page's own props stay", async ({
  allowBrowserError,
  page,
}) => {
  allowBrowserError({
    kind: "console",
    message: /status of 500/u,
    url: CONTROLS,
  });
  let failing = true;
  await page.route(CONTROLS, (route) =>
    failing ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await openWelcome(page);
  await chooseLayer(page, "Action · details");
  const props = await propsOf(page);
  await expect(props.getByRole("alert")).toHaveText(
    "Props couldn’t be loaded.",
  );
  failing = false;
  await props.getByRole("button", { name: "Try again" }).click();
  await expect(props.getByRole("textbox", { name: "Label" })).toHaveValue(
    "View details",
  );
});
