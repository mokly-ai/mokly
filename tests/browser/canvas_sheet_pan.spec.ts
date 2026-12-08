import { expect, type Locator, type Page } from "@playwright/test";

import { test } from "./browser_test.js";
import { openInspectFold, openPanelTab } from "./panel_actions.js";
import { chooseOwnExample, openVariant } from "./workspace_actions.js";

test.use({ viewport: { width: 390, height: 844 } });

/** The gap that the pan leaves between the lowest mark and the sheet. */
const GAP = 8;

/** Layout places each edge on a grid of a fraction of a pixel. */
const ROUNDING = 0.05;

/**
 * The canvas draws on whole pixels, so the pan moves whole pixels: the
 * marks end up to a pixel past the place that the rule names, on the side
 * that keeps the gap and the entry bar clear.
 */
const WHOLE_PIXEL = 1 + ROUNDING;

/** How far a value stands past a place, toward the side that the pan keeps. */
function past(value: number, place: number): number {
  return value - place;
}

const MEMBERS = "/view/example/team/members/";

/** The top and the bottom edge of a part of the page, in page pixels. */
interface Extent {
  top: number;
  bottom: number;
}

async function extent(locator: Locator): Promise<Extent> {
  await expect(locator).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error("the part has no box");
  return { top: box.y, bottom: box.y + box.height };
}

function panel(page: Page): Locator {
  return page.getByRole("region", { name: "Panel" });
}

function selection(page: Page): Locator {
  return page.getByRole("img", { name: /selected, \d+ by \d+$/u });
}

/**
 * The extent of the drawn selection's marks: the selection with its handles
 * and its tags, and a selected frame's label. `own` is the top of the
 * selection's own marks, its name tag or the frame's label.
 */
async function marks(page: Page): Promise<Extent & { own: number }> {
  await expect(selection(page)).toBeVisible();
  return selection(page).evaluate((drawn) => {
    const parts = [drawn, ...drawn.querySelectorAll("*")];
    const caption = drawn
      .closest("figure")
      ?.querySelector(":scope > figcaption");
    if (drawn.getAttribute("data-canvas-selection") === "frame" && caption)
      parts.push(caption);
    const boxes = parts
      .map((part) => part.getBoundingClientRect())
      .filter((box) => box.width > 0 || box.height > 0);
    const top = Math.min(...boxes.map((box) => box.top));
    return {
      bottom: Math.max(...boxes.map((box) => box.bottom)),
      own: top,
      top,
    };
  });
}

/** The bottom of the entry bar, the top of the strip above the sheet. */
async function barBottom(page: Page): Promise<number> {
  return (await extent(page.locator("[data-entry-bar]"))).bottom;
}

/** Expect the sheet open at its compact height, 64% of the canvas's height. */
async function expectCompactSheet(page: Page): Promise<number> {
  const canvas = await extent(page.locator("[data-mokly-stage]"));
  await expect
    .poll(async () => {
      const sheet = await extent(panel(page));
      return Math.round(sheet.bottom - sheet.top);
    })
    .toBe(Math.round((canvas.bottom - canvas.top) * 0.64));
  return (await extent(panel(page))).top;
}

/**
 * Expect the marks to end 8px above the compact sheet, below the entry bar:
 * the least pan of marks that fit, within the pixel that the pan rounds.
 */
async function expectMarksAboveSheet(page: Page): Promise<void> {
  const sheetTop = await expectCompactSheet(page);
  await expect
    .poll(async () => past(sheetTop - GAP, (await marks(page)).bottom))
    .toBeGreaterThanOrEqual(-ROUNDING);
  expect(past(sheetTop - GAP, (await marks(page)).bottom)).toBeLessThan(
    WHOLE_PIXEL,
  );
  expect((await marks(page)).top).toBeGreaterThanOrEqual(
    (await barBottom(page)) - ROUNDING,
  );
}

/** Expect the marks to reach into the gap above the sheet, or under it. */
async function expectMarksUnderSheet(page: Page): Promise<void> {
  const sheetTop = await expectCompactSheet(page);
  await expect
    .poll(async () => (await marks(page)).bottom)
    .toBeGreaterThan(sheetTop - GAP + 1);
}

/**
 * Expect the selection's own top, its name tag or its frame's label, at the
 * entry bar's bottom, within the pixel that the pan rounds below it.
 */
async function expectOwnTopAtBar(page: Page): Promise<void> {
  const bar = await barBottom(page);
  await expect
    .poll(async () => past((await marks(page)).own, bar))
    .toBeLessThan(WHOLE_PIXEL);
  expect(past((await marks(page)).own, bar)).toBeGreaterThanOrEqual(-ROUNDING);
}

/** Open the panel sheet through the dock, on its Inspect tab. */
async function openInspectSheet(page: Page): Promise<void> {
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: /^(Browse|Inspect)$/u })
    .click();
  await openPanelTab(page, "Inspect");
}

/** Choose an instance in Inspect's Components list. */
async function chooseInstance(page: Page, name: string): Promise<void> {
  const list = await openInspectFold(page, "components");
  await list.getByRole("button", { name, exact: true }).click();
}

test("an instance chosen in the expanded Inspect sheet lowers the sheet and pans its marks to 8px above it", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openInspectSheet(page);
  await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(
    page.getByRole("button", { name: "Make panel compact" }),
  ).toBeVisible();
  await chooseInstance(page, "Workspace member · member");
  await expect(
    page.getByRole("button", { name: "Expand panel" }),
  ).toBeVisible();
  await expectMarksAboveSheet(page);
});

test("the pill opens the sheet over a tapped selection and pans its marks above the sheet", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openInspectSheet(page);
  await page.getByRole("button", { name: "Close panel" }).click();
  await page
    .frameLocator('iframe[data-workspace-frame="mobile"]:visible')
    .getByText("Priya Nair")
    .click();
  await expect(selection(page)).toHaveAccessibleName(
    "Workspace member selected, 316 by 68",
  );
  // The tap selects in place: with no sheet open, the canvas stays.
  const tapped = await marks(page);
  await page.getByRole("button", { name: /^Workspace member/u }).click();
  await expectMarksAboveSheet(page);
  expect((await marks(page)).top).toBeLessThan(tapped.top);
});

test("an instance taller than the strip pans until its name tag meets the entry bar", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openInspectSheet(page);
  await chooseInstance(page, "Workspace panel · workspace-panel");
  await expectOwnTopAtBar(page);
  // Its lower part stays under the sheet.
  expect((await marks(page)).bottom).toBeGreaterThan(
    await expectCompactSheet(page),
  );
});

test("a tap on the canvas above the open sheet selects in place and does not pan", async ({
  page,
}) => {
  await page.goto(MEMBERS);
  await openInspectSheet(page);
  // The Members panel's head stands above the sheet; its marks do not fit
  // the strip, so a pan would bring its name tag to the entry bar.
  await page
    .frameLocator('iframe[data-workspace-frame="mobile"]:visible')
    .getByRole("heading", { name: "Members" })
    .click();
  await expect(selection(page)).toHaveAccessibleName(
    /^Workspace panel selected/u,
  );
  const tapped = await marks(page);
  expect(tapped.own).toBeGreaterThan((await barBottom(page)) + 100);
  // A pan would run on the next frame; the page then draws the same place
  // twice, once for each frame.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect((await marks(page)).own).toBe(tapped.own);
});

/**
 * Move the canvas down from the empty canvas at its left edge, just below
 * the entry bar, so that a drag of 200px stays above the open sheet.
 */
async function dragCanvasDown(page: Page, distance: number): Promise<void> {
  const start = (await barBottom(page)) + 10;
  await page.mouse.move(8, start);
  await page.mouse.down();
  await page.mouse.move(8, start + distance, { steps: 6 });
  await page.mouse.up();
}

async function openBrowseSheet(page: Page): Promise<void> {
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Browse" })
    .click();
  await openPanelTab(page, "Browse");
}

test("a saved variant's row in the Browse sheet pans its selected frame above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/disabled/");
  await expect(selection(page)).toHaveAccessibleName(/^Disabled · Light/u);
  await openBrowseSheet(page);
  // Move the frame down under the open sheet, from the strip above it.
  await dragCanvasDown(page, 200);
  await expectMarksUnderSheet(page);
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
  await expect(selection(page)).toHaveAccessibleName(/^Disabled · Light/u);
  await openBrowseSheet(page);
  await openVariant(page, "Secondary");
  await expect(page).toHaveURL(/\/components\/action\/secondary\/$/u);
  await expect(selection(page)).toHaveAccessibleName(/^Secondary · Light/u);
  await expectOwnTopAtBar(page);
  expect((await marks(page)).bottom).toBeGreaterThan(
    await expectCompactSheet(page),
  );
});

test("the dock opens the Browse sheet over a selected frame and pans it above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/disabled/");
  await expect(selection(page)).toHaveAccessibleName(/^Disabled · Light/u);
  // Move the frame down, under the place of the sheet.
  await dragCanvasDown(page, 300);
  await openBrowseSheet(page);
  await expectMarksAboveSheet(page);
});

test("the set's own example row in the Browse sheet pans its frame above the sheet", async ({
  page,
}) => {
  await page.goto("/view/example/components/action/");
  await openBrowseSheet(page);
  await chooseOwnExample(page, "Action");
  await expect(selection(page)).toHaveAccessibleName(/^Action · Light/u);
  // Move the frame down under the open sheet, and choose it again.
  await dragCanvasDown(page, 200);
  await expectMarksUnderSheet(page);
  await chooseOwnExample(page, "Action");
  await expectMarksAboveSheet(page);
});
