/**
 * The nested depth of Highlight components on the example's Welcome screen,
 * under the explorer contract and the label rule: in Inspect, the Toolbar's
 * selected first Action focuses its own frame's highlight on the Toolbar's
 * two Actions; the selection's name tag stands in the place of the selected
 * Action's label, clear of the highlight's scrim; the label of the second
 * Action, whose place above the first Action covers, stands just below its
 * box; and the other frame keeps the outermost depth. A press of a focused
 * label selects its Action, whose name tag then takes the label's place, so
 * focus moves to the selected tab. The hover outline of a Layers row outside
 * every highlighted component keeps its name tag clear of the scrim too. The
 * page draws and measures the labels.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import {
  drawnSelection,
  openWelcome,
  primaryAction,
} from "./canvas_selection_actions.js";
import { layer } from "./layers_actions.js";
import {
  canvasFrame,
  openPanelTab,
  setFrames,
  zoomToTags,
} from "./workspace_actions.js";

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

/**
 * The highlight labels that stand over a frame, by text, each with its box.
 * A label stands at most 22px above the frame's box.
 */
async function labelsOver(page: Page, frame: string) {
  const area = await boxOf(page.locator(frame));
  const labels: { box: Box; text: string }[] = [];
  for (const label of await page
    .locator("[data-mokly-label-layer]")
    .getByRole("button")
    .all()) {
    const box = await boxOf(label);
    const over =
      box.x >= area.x - 1 &&
      box.x < area.x + area.width &&
      box.y >= area.y - 30 &&
      box.y < area.y + area.height;
    if (over) labels.push({ box, text: (await label.textContent()) ?? "" });
  }
  return labels.sort((a, b) => a.text.localeCompare(b.text));
}

/** Show the mobile frames alone, at a zoom that shows the tags, in Inspect. */
async function showMobileFrames(page: Page): Promise<void> {
  await openPanelTab(page, "Browse");
  await setFrames(page, { mobile: true, desktop: false });
  await openPanelTab(page, "Inspect");
  await zoomToTags(page);
}

/** Turn Highlight components on or off with its switch in the Browse tab. */
async function highlight(page: Page, on: boolean): Promise<void> {
  await openPanelTab(page, "Browse");
  await page
    .getByRole("switch", { name: "Highlight components", exact: true })
    .setChecked(on);
  await openPanelTab(page, "Inspect");
}

/**
 * The pixels of a tag's inner area, inside its rounded corners. The shot
 * leaves the caret as it is, because hiding it changes each frame's page,
 * which ends a hover outline.
 */
async function innerShot(page: Page, tag: Locator): Promise<Buffer> {
  const box = await boxOf(tag);
  return page.screenshot({
    caret: "initial",
    clip: {
      x: box.x + 4,
      y: box.y + 4,
      width: box.width - 8,
      height: box.height - 8,
    },
  });
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

test("a selected nested Action focuses its frame's highlight on the Toolbar's Actions, gives its label's place to its name tag, and moves its stacked neighbour's label below its box", async ({
  page,
}) => {
  await openWelcome(page);
  await showMobileFrames(page);
  // Without the highlight, the first click selects the innermost component.
  await primaryAction(page).click();
  const action = drawnSelection(page, "Action");
  await expect(action).toBeVisible();
  await highlight(page, true);

  const light = canvasFrame("mobile");
  const texts = async (frame: string) =>
    (await labelsOver(page, frame)).map(({ text }) => text);
  await expect.poll(() => texts(light)).toEqual(["Action · secondary"]);
  await expect
    .poll(() => texts(canvasFrame("mobile", "dark")))
    .toEqual(["Action · details", "Toolbar · toolbar"]);

  const nameTag = action.locator(".mbk-canvas-selection-name");
  await expect(nameTag).toHaveText("Action");
  const neighbour = page
    .frameLocator(light)
    .getByRole("link", { name: "Browse welcome" });
  // The gap between the second Action's link and the label below it.
  const gap = async () => {
    const [label] = await labelsOver(page, light);
    const below = await boxOf(neighbour);
    return label!.box.y - (below.y + below.height);
  };
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
  await expect.poll(gap).toBeLessThan(12);
  await expect
    .poll(async () => {
      const [label] = await labelsOver(page, light);
      return overlaps(label!.box, await boxOf(nameTag));
    })
    .toBe(false);

  // The scrim leaves the name tag clear, so its pixels stay the same when the
  // highlight ends. The pointer rests outside the canvas, so no hover outline
  // draws.
  await page.mouse.move(0, 0);
  const lit = await innerShot(page, nameTag);
  await highlight(page, false);
  await expect
    .poll(async () => (await innerShot(page, nameTag)).equals(lit))
    .toBe(true);
  await highlight(page, true);
  await expect.poll(() => texts(light)).toEqual(["Action · secondary"]);

  // A press of the second Action's label selects that Action, whose name tag
  // then takes the label's place, so focus moves to the selected tab.
  const label = page
    .locator("[data-mokly-label-layer]")
    .getByRole("button", { name: "Action · secondary", exact: true });
  await label.focus();
  await page.keyboard.press("Enter");
  await expect(label).toHaveCount(0);
  await expect(
    page.getByRole("tab", { name: "Inspect", exact: true }),
  ).toBeFocused();
  // The selection now outlines the second Action.
  await expect
    .poll(async () =>
      Math.abs((await boxOf(action)).y - (await boxOf(neighbour)).y),
    )
    .toBeLessThan(4);
});

test("the name tag of a Layers row's hover outline reads the same over a highlight's scrim as without the highlight", async ({
  page,
}) => {
  await openWelcome(page);
  // Tall enough for the head of the frame's page at a zoom that shows tags.
  await page.setViewportSize({ width: 1440, height: 1600 });
  await showMobileFrames(page);
  const tag = page
    .locator('[data-canvas-hover="element"]')
    .getByText("header.example-head");
  const shot = async () => {
    await layer(page, "header.example-head").hover();
    await expect(tag).toBeVisible();
    return innerShot(page, tag);
  };
  const plain = await shot();
  await highlight(page, true);
  await expect(page.locator(".mbk-highlight-layer").first()).toBeVisible();
  await expect.poll(async () => (await shot()).equals(plain)).toBe(true);
});
