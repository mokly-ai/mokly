/**
 * The actions and the measures of the compact layout's sheet pan specs, at
 * a phone's size: the drawn selection's marks, the entry bar, the panel
 * sheet, and the ways that a reader opens the sheet and moves the canvas.
 */

import { expect, type Locator, type Page } from "@playwright/test";

import { openInspectFold, openPanelTab } from "./panel_actions.js";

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

export const MEMBERS = "/view/example/team/members/";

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

export function selection(page: Page): Locator {
  return page.getByRole("img", { name: /selected, \d+ by \d+$/u });
}

/** The boxes of the parts that a locator finds, in page pixels. */
async function boxes(locator: Locator): Promise<Extent[]> {
  const found: Extent[] = [];
  for (const part of await locator.all()) {
    const box = await part.boundingBox();
    if (box && (box.width > 0 || box.height > 0))
      found.push({ top: box.y, bottom: box.y + box.height });
  }
  return found;
}

/**
 * The extent of the drawn selection's marks: the selection with its handles
 * and its tags, the name of a selected frame on its label, and the
 * highlight labels. `own` is the top of the selection's own marks, its name
 * tag or the frame's label.
 */
export async function marks(page: Page): Promise<Extent & { own: number }> {
  const drawn = selection(page);
  await expect(drawn).toBeVisible();
  const name = /^(.*) selected, /u.exec(
    (await drawn.getAttribute("aria-label")) ?? "",
  )?.[1];
  // A selected frame's label holds its name and its size tag, so the one
  // part of the frame that holds both texts is the label.
  const size = /, (\d+) by (\d+)$/u.exec(
    (await drawn.getAttribute("aria-label")) ?? "",
  );
  const label =
    name === undefined || size === null
      ? []
      : await boxes(
          page
            .getByRole("figure")
            .filter({ has: drawn })
            .locator("*")
            .filter({ hasText: name })
            .filter({ hasText: `${size[1]} × ${size[2]}` })
            .filter({ hasNot: drawn }),
        );
  const own = [
    ...(await boxes(drawn)),
    ...(await boxes(drawn.locator("*"))),
    ...label,
  ];
  const all = [...own, ...(await boxes(highlightLabels(page)))];
  return {
    bottom: Math.max(...all.map((box) => box.bottom)),
    own: Math.min(...own.map((box) => box.top)),
    top: Math.min(...all.map((box) => box.top)),
  };
}

/** The highlight labels over the frames, which Highlight components draws. */
export function highlightLabels(page: Page): Locator {
  return page.locator("[data-mokly-label-layer]").getByRole("button");
}

/** The bottom of the entry bar, the top of the strip above the sheet. */
export async function barBottom(page: Page): Promise<number> {
  return (await extent(page.locator("[data-entry-bar]"))).bottom;
}

/** Expect the sheet open at its compact height, 64% of the canvas's height. */
export async function expectCompactSheet(page: Page): Promise<number> {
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
export async function expectMarksAboveSheet(page: Page): Promise<void> {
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
export async function expectMarksUnderSheet(page: Page): Promise<void> {
  const sheetTop = await expectCompactSheet(page);
  await expect
    .poll(async () => (await marks(page)).bottom)
    .toBeGreaterThan(sheetTop - GAP + 1);
}

/**
 * Expect the selection's own top, its name tag or its frame's label, at the
 * entry bar's bottom, within the pixel that the pan rounds below it.
 */
export async function expectOwnTopAtBar(page: Page): Promise<void> {
  const bar = await barBottom(page);
  await expect
    .poll(async () => past((await marks(page)).own, bar))
    .toBeLessThan(WHOLE_PIXEL);
  expect(past((await marks(page)).own, bar)).toBeGreaterThanOrEqual(-ROUNDING);
}

/** Open the panel sheet through the dock, on its Inspect tab. */
export async function openInspectSheet(page: Page): Promise<void> {
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: /^(Browse|Inspect)$/u })
    .click();
  await openPanelTab(page, "Inspect");
}

/** Choose an instance in Inspect's Components list. */
export async function chooseInstance(page: Page, name: string): Promise<void> {
  const list = await openInspectFold(page, "components");
  await list.getByRole("button", { name, exact: true }).click();
}

/**
 * Move the canvas down from the empty canvas at its left edge, just below
 * the entry bar, so that a drag of 200px stays above the open sheet.
 */
export async function dragCanvasDown(
  page: Page,
  distance: number,
): Promise<void> {
  const start = (await barBottom(page)) + 10;
  await page.mouse.move(8, start);
  await page.mouse.down();
  await page.mouse.move(8, start + distance, { steps: 6 });
  await page.mouse.up();
}

export async function openBrowseSheet(page: Page): Promise<void> {
  await page
    .getByRole("group", { name: "Canvas controls" })
    .getByRole("button", { name: "Browse" })
    .click();
  await openPanelTab(page, "Browse");
}
