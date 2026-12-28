/**
 * The canvas under the rules of each tab of the right panel, as the selection
 * canvas contract's "Clicks By Tab" gives them: in the Browse tab a link
 * follows, and in Inspect a click or Enter on it selects its component; a
 * modified or a middle click on a marked link opens a new tab in both tabs;
 * in the Browse tab a highlight only draws, so a link inside a highlighted
 * component follows, and a highlight label takes the clicks over it, selects
 * its component, and selects Inspect, where the selection's name tag takes
 * the label's place and the Inspect tab takes the label's focus; on a use
 * case, which has no Inspect, a label only draws, so a click on it reaches
 * the page; and on a
 * variant set the Browse tab selects a frame, which Escape and the empty
 * canvas clear, after an Escape that ends the highlight.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  anyDrawnSelection,
  drawnSelection,
  emptyCanvasPoint,
  openWelcome,
  selection,
} from "./canvas_selection_actions.js";
import { openPanelTab } from "./panel_actions.js";
import { useCaseStep } from "./use_case_steps.js";
import {
  canvasFrame,
  chooseViewport,
  setFrames,
  zoomToTags,
} from "./workspace_actions.js";

/** Welcome's address, also after the Frames filter names its viewport. */
const WELCOME = /\/view\/example\/screens\/welcome\/(?:\?viewport=mobile)?$/u;

/** The address of the details screen, which Welcome's links open. */
const DETAILS = /\/view\/example\/screens\/details\//u;

/** The Action's View details link in Welcome's Mobile · Light frame. */
const viewDetails = (page: Page) =>
  page
    .frameLocator(canvasFrame("mobile"))
    .getByRole("link", { name: "View details", exact: true });

/** Turn Highlight components on with its switch in the Browse tab. */
async function highlightComponents(page: Page): Promise<Locator> {
  await openPanelTab(page, "Browse");
  const toggle = page.getByRole("switch", {
    name: "Highlight components",
    exact: true,
  });
  await toggle.check();
  await expect(page.locator(".mbk-highlight-layer").first()).toBeVisible();
  return toggle;
}

test("in Inspect a click or Enter on a link selects its component and does not follow it, and in the Browse tab the link follows", async ({
  page,
}) => {
  await openWelcome(page);
  await viewDetails(page).click();
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expect(page).toHaveURL(WELCOME);
  // Escape clears the selection, and Enter on the focused link selects the
  // Action again, as a click does.
  await page.getByRole("tab", { name: "Inspect", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(anyDrawnSelection(page)).toHaveCount(0);
  await viewDetails(page).focus();
  await page.keyboard.press("Enter");
  await expect(drawnSelection(page, "Action")).toBeVisible();
  await expect(page).toHaveURL(WELCOME);

  await openPanelTab(page, "Browse");
  await viewDetails(page).click();
  await expect(page).toHaveURL(DETAILS);
});

test("a modified or a middle click on a marked link opens a new tab and selects nothing, in the Browse tab and in Inspect", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  for (const tab of ["Browse", "Inspect"] as const) {
    await openPanelTab(page, tab);
    await test.step(`a modified click in ${tab}`, async () => {
      const opened = page.context().waitForEvent("page");
      await viewDetails(page).click({ modifiers: ["ControlOrMeta"] });
      await (await opened).close();
    });
    await test.step(`a middle click in ${tab}`, async () => {
      const opened = page.context().waitForEvent("page");
      await viewDetails(page).click({ button: "middle" });
      await (await opened).close();
    });
    await expect(page).toHaveURL(WELCOME);
    await expect(anyDrawnSelection(page)).toHaveCount(0);
  }
  await expect(selection(page)).toContainText(
    "Click an element on a frame, or select a row in Layers.",
  );
});

test("in the Browse tab Highlight components only draws, so a link inside a highlighted component follows", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  await highlightComponents(page);
  await viewDetails(page).click();
  await expect(page).toHaveURL(DETAILS);
});

test("in the Browse tab a highlight label takes the clicks over it, also over a page link, and selects its component and Inspect, whose name tag takes the label's place, so focus moves to the Inspect tab", async ({
  page,
}) => {
  await openWelcome(page, "Browse");
  // Mobile · Light alone fits at a zoom that shows the labels.
  await chooseViewport(page, "mobile");
  await setFrames(page, { dark: false });
  await highlightComponents(page);
  const label = page.getByRole("button", {
    name: "Toolbar · toolbar",
    exact: true,
  });
  const link = page
    .frameLocator(canvasFrame("mobile"))
    .getByRole("link", { name: "Open the details screen", exact: true });
  // The label stands over a part of the link, as the mockup of the Browse
  // tab's highlight draws it; a click on that part reaches the label.
  await label.click({ trial: true });
  const covered = await coveredPart(label, link);
  await label.click({ position: covered });
  const inspect = page.getByRole("tab", { name: "Inspect", exact: true });
  await expect(inspect).toHaveAttribute("aria-selected", "true");
  await expect(drawnSelection(page, "Toolbar")).toBeVisible();
  await expect(page).toHaveURL(WELCOME);
  // The Toolbar's name tag takes the place of the pressed label, so focus
  // moves to the tab that the press selected.
  await expect(label).toHaveCount(0);
  await expect(inspect).toBeFocused();
  // An Escape while another label has focus ends the highlight, and that
  // label goes with it, so focus moves to the tab that shows.
  await page
    .getByRole("button", { name: "Action · details", exact: true })
    .focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
  await expect(inspect).toBeFocused();
  await expect(drawnSelection(page, "Toolbar")).toBeVisible();
});

test("on a use case Highlight components labels each step's components, Escape ends it, and a click on a label reaches the page under it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/view/example/tour/");
  await chooseViewport(page, "mobile");
  await zoomToTags(page);
  const toggle = await highlightComponents(page);
  const label = page.getByText("Toolbar · toolbar", { exact: true });
  await expect(label).toHaveCount(2);
  await expect(page.locator("button.mbk-highlight-label")).toHaveCount(0);

  const link = useCaseStep(page, 1)
    .frameLocator("iframe")
    .getByRole("link", { name: "Open the details screen", exact: true });
  await link.focus();
  await page.keyboard.press("Escape");
  await expect(label).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect(toggle).not.toBeChecked();

  await toggle.check();
  await expect(label).toHaveCount(2);
  const covered = await coveredPart(label.first(), link);
  const over = (await label.first().boundingBox())!;
  await page.mouse.click(over.x + covered.x, over.y + covered.y);
  await expect(page).toHaveURL(DETAILS);
});

test("in the Browse tab a frame's label selects its frame, an Escape that ends Highlight components keeps it, and Escape or the empty canvas clears it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/view/example/components/toolbar/");
  const label = page.getByRole("button", {
    name: "Default · Light",
    exact: true,
  });
  const frame = page.getByRole("img", {
    name: /^Default · Light selected, \d+ by \d+$/u,
  });
  await label.click();
  await expect(frame).toBeVisible();
  await expect(
    page.locator('[data-inspect-section="variants"] [data-checked]'),
  ).toHaveText("Default");
  const toggle = await highlightComponents(page);
  const link = page
    .frameLocator(
      'iframe[data-workspace-variant="example/components/toolbar/default"][data-workspace-color-scheme="light"]',
    )
    .getByRole("link", { name: "Browse details", exact: true });
  // The frame forwards an Escape that its page does not take. That Escape
  // ends the highlight, returns focus to the switch, and does nothing more.
  await link.focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".mbk-highlight-layer")).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect(frame).toBeVisible();
  await link.focus();
  await page.keyboard.press("Escape");
  await expect(frame).toBeHidden();

  await label.click();
  await expect(frame).toBeVisible();
  const point = await emptyCanvasPoint(page);
  await page.mouse.click(point.x, point.y);
  await expect(frame).toBeHidden();
});

/**
 * The middle of the part of `link` that `label` covers, from the label's top
 * left corner. The part must not be empty.
 */
async function coveredPart(
  label: Locator,
  link: Locator,
): Promise<{ x: number; y: number }> {
  const over = (await label.boundingBox())!;
  const under = (await link.boundingBox())!;
  const left = Math.max(over.x, under.x);
  const right = Math.min(over.x + over.width, under.x + under.width);
  const top = Math.max(over.y, under.y);
  const bottom = Math.min(over.y + over.height, under.y + under.height);
  expect({ wide: right > left, high: bottom > top }).toEqual({
    wide: true,
    high: true,
  });
  return {
    x: (left + right) / 2 - over.x,
    y: (top + bottom) / 2 - over.y,
  };
}
