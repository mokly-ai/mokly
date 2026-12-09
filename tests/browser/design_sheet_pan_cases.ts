import { expect, type Locator, type Page } from "@playwright/test";

import type { test as baseTest } from "./browser_test.js";
import type { DesignDocument } from "./design_canvas_cases.js";
import {
  AT_REST,
  CLOSED_AT_REST,
  EXACT_FIT,
  NESTED,
  PANNED,
  PHONE,
  ROUNDED_FIT,
  SHORT_PHONE,
  STORIES,
  TALL_PHONE,
  USAGE,
  type Phone,
  type SheetState,
} from "./design_sheet_pan_states.js";

/** The gap that the pan leaves between the lowest mark and the sheet. */
const GAP = 8;

/**
 * Layout places the sheet's top on its grid of 1/64px, while the pan moves
 * the frame by an exact distance, so a mark can end a hundredth of a pixel
 * past the place that the pan aims at: lower than the gap allows, or, where
 * the marks fill the strip, above the entry bar's bottom.
 */
const ROUNDING = 0.05;

/**
 * Where the compact stage stands its frame at rest: 84px below the top of
 * the work area, which starts under the 48px top bar.
 */
const REST_TOP = 132;

/** The bottom of the 52px entry bar, at the top of the work area. */
const BAR_BOTTOM = 100;

/** The top and the bottom edge of a part of the page, in page pixels. */
interface Extent {
  top: number;
  bottom: number;
}

/** A part's extent, once the part shows. */
async function extent(part: string, locator: Locator): Promise<Extent> {
  await expect(locator, part).toBeVisible();
  const box = await locator.boundingBox();
  if (box === null) throw new Error(`${part} has no box`);
  return { top: box.y, bottom: box.y + box.height };
}

/** A state's drawn selection, and the frame that holds it. */
function selectionOf(page: Page, state: SheetState) {
  const selection = page.getByRole("img", {
    name: state.selection,
    exact: true,
  });
  return {
    selection,
    frame: page.getByRole("figure").filter({ has: selection }),
  };
}

/**
 * The marks of a state's selection with their extents: the box, each
 * handle, the name tag or a selected frame's label, the size tag, and the
 * state's highlight label.
 */
async function marks(page: Page, state: SheetState) {
  const { frame, selection } = selectionOf(page, state);
  await expect(selection, state.path).toBeVisible();
  const parts: [string, Locator][] = [["box", selection]];
  for (const [index, handle] of (
    await selection.locator(".cv-sel-handle").all()
  ).entries())
    parts.push([`handle ${index + 1}`, handle]);
  parts.push(
    state.frame
      ? ["frame label", frame.locator("figcaption")]
      : ["name tag", selection.locator(".cv-sel-name")],
    ["size tag", selection.locator(".cv-sel-size")],
  );
  if (state.label !== undefined)
    parts.push([
      `label ${state.label}`,
      frame.getByRole("link", { name: state.label, exact: true }),
    ]);
  const extents: [string, Extent][] = [];
  for (const [part, locator] of parts)
    extents.push([part, await extent(`${state.path} ${part}`, locator)]);
  return extents;
}

/** One mark of a state's selection, by its part's name. */
function mark(drawn: readonly [string, Extent][], name: string): Extent {
  const found = drawn.find(([part]) => part === name);
  if (found === undefined) throw new Error(`no ${name}`);
  return found[1];
}

/** The top of a state's selected frame, which the pan moves. */
async function frameTop(page: Page, state: SheetState): Promise<number> {
  const { frame } = selectionOf(page, state);
  return (await extent(`${state.path} frame`, frame)).top;
}

/**
 * Opens a state on a phone and checks that the sheet opens at its first
 * height, and that each mark stands between the entry bar and 8px above
 * the sheet. Returns the marks, the lowest mark's bottom, the sheet's top,
 * and the top of the selection's frame.
 */
async function expectMarksAboveSheet(
  page: Page,
  design: DesignDocument,
  state: SheetState,
  phone: Phone,
) {
  const where = `${state.path} (work area ${phone.work ?? phone.height - 48}px)`;
  await page.setViewportSize({ width: phone.width, height: phone.height });
  await page.goto(design(state.path, "mobile"));
  // Playwright sets whole-pixel viewports only, so the page itself gives the
  // work area a height between whole pixels.
  if (phone.work !== undefined)
    await page.locator(".cv-work").evaluate((area, height) => {
      area.style.flex = "none";
      area.style.height = `${height}px`;
    }, phone.work);
  // The sheet stands over the canvas, so a part under it still counts as
  // visible: compare each part's edges with the sheet's top edge.
  const sheet = await extent(
    `${where} sheet`,
    page.getByRole("region", { name: "Panel", exact: true }),
  );
  expect(sheet.top, `${where} sheet`).toBeCloseTo(phone.sheetTop, 1);
  const bar = await extent(`${where} entry bar`, page.locator(".cv-entry-bar"));
  const drawn = await marks(page, state);
  for (const [part, mark] of drawn) {
    expect(mark.top, `${where} ${part} top`).toBeGreaterThanOrEqual(
      bar.bottom - ROUNDING,
    );
    expect(mark.bottom, `${where} ${part} bottom`).toBeLessThanOrEqual(
      sheet.top - GAP + ROUNDING,
    );
  }
  return {
    drawn,
    frameTop: await frameTop(page, state),
    lowest: Math.max(...drawn.map(([, mark]) => mark.bottom)),
    sheetTop: sheet.top,
  };
}

/** Each mark's edges, rounded to a hundredth of a pixel. */
function edges(drawn: readonly [string, Extent][] | undefined) {
  const round = (value: number) => Math.round(value * 100) / 100;
  return (drawn ?? []).map(([part, mark]) => [
    part,
    round(mark.top),
    round(mark.bottom),
  ]);
}

/**
 * On a phone, the open panel sheet stands below every mark of the
 * selection: where it would cover a mark, the canvas pans the least
 * distance that puts the lowest mark 8px above the sheet at its first
 * height, at every phone height, and otherwise it stays at rest. Marks that
 * fill the strip between the entry bar and that place exactly take the
 * pan. Marks that do not fit move until the top of the selection's name
 * tag, or of a selected frame's label, meets the entry bar's bottom. Only
 * `layers/default/highlight-nested-closed` keeps the pan with the sheet
 * closed. A closed state that stands for a tap on the canvas, such as
 * `inspect/selection/secondary`, which Close panel of `layers/sheet` opens,
 * keeps the rest place.
 */
export function registerSheetPanCases(
  test: typeof baseTest,
  design: DesignDocument,
) {
  test("mobile: the canvas pans a selection's marks above the open panel sheet, or keeps them at rest above it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: PHONE.width, height: PHONE.height });
    // Marks that do not fit above the sheet: the frame's label meets the
    // entry bar's bottom, and the lower part of the marks stays under the
    // sheet.
    for (const state of STORIES) {
      await page.goto(design(state.path, "mobile"));
      const drawn = await marks(page, state);
      const sheet = await extent(
        `${state.path} sheet`,
        page.getByRole("region", { name: "Panel", exact: true }),
      );
      expect(
        mark(drawn, "frame label").top,
        `${state.path} frame label top`,
      ).toBeCloseTo(BAR_BOTTOM, 1);
      expect(
        mark(drawn, "size tag").bottom,
        `${state.path} size tag bottom`,
      ).toBeGreaterThan(sheet.top);
    }
    // A taller phone fits the same marks, so the canvas pans them.
    for (const state of STORIES) {
      const tall = await expectMarksAboveSheet(page, design, state, TALL_PHONE);
      expect(tall.lowest, `${state.path} lowest mark`).toBeCloseTo(
        tall.sheetTop - GAP,
        1,
      );
    }
    // A shorter phone pans a selection that clears the catalogue phone's
    // sheet.
    const short = await expectMarksAboveSheet(page, design, USAGE, SHORT_PHONE);
    expect(short.lowest, `${USAGE.path} lowest mark`).toBeCloseTo(
      short.sheetTop - GAP,
      1,
    );
    // Marks that fill the strip exactly take the full pan, about 13px, also
    // where layout rounds the sheet's height.
    for (const phone of [EXACT_FIT, ROUNDED_FIT]) {
      const fit = await expectMarksAboveSheet(page, design, USAGE, phone);
      expect(
        fit.lowest,
        `${USAGE.path} (work area ${phone.work}px) lowest mark`,
      ).toBeCloseTo(fit.sheetTop - GAP, 1);
    }
    for (const state of AT_REST) {
      const rest = await expectMarksAboveSheet(page, design, state, PHONE);
      expect(rest.frameTop, `${state.path} frame`).toBeCloseTo(REST_TOP, 1);
    }
    const panned = new Map<string, [string, Extent][]>();
    for (const state of PANNED) {
      const { drawn, lowest, sheetTop } = await expectMarksAboveSheet(
        page,
        design,
        state,
        PHONE,
      );
      expect(lowest, `${state.path} lowest mark`).toBeCloseTo(
        sheetTop - GAP,
        1,
      );
      panned.set(state.path, drawn);
    }
    // Close panel of the nested highlight opens its closed state, the only
    // closed state that keeps the pan.
    await page.goto(
      design("design/canvas/layers/default/highlight-nested-closed", "mobile"),
    );
    expect(edges(await marks(page, NESTED))).toEqual(
      edges(panned.get(NESTED.path)),
    );
    // A closed state that stands for a tap on the canvas keeps the rest
    // place.
    await page.goto(design(CLOSED_AT_REST.path, "mobile"));
    expect(
      await frameTop(page, CLOSED_AT_REST),
      `${CLOSED_AT_REST.path} frame`,
    ).toBeCloseTo(REST_TOP, 1);
  });
}
