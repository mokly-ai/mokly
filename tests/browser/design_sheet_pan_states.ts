/*
 * The phones and the Canvas states that the sheet pan cases open: each
 * state's selection by its accessible name, as `design_sheet_pan_cases.ts`
 * reads it.
 */

/**
 * A phone's viewport and the top of its panel sheet at its first height,
 * worked out by hand: the work area spans from y 48, under the top bar, to
 * the viewport's bottom, or over the height that the page forces on it, and
 * the sheet takes the lower 64% of it.
 */
export interface Phone {
  width: number;
  height: number;
  work?: number;
  sheetTop: number;
}

/** The catalogue's phone: the sheet's top stands at 48 + 0.36 × 796. */
export const PHONE: Phone = { width: 390, height: 844, sheetTop: 334.56 };

/** A shorter phone: the sheet's top stands at 48 + 0.36 × 616. */
export const SHORT_PHONE: Phone = { width: 390, height: 664, sheetTop: 269.76 };

/** A taller phone: the sheet's top stands at 48 + 0.36 × 836. */
export const TALL_PHONE: Phone = { width: 390, height: 884, sheetTop: 348.96 };

/**
 * A work area of 612.5px, whose strip from the entry bar's bottom at y 100
 * to 8px above the sheet holds 0.36 × 612.5 − 8 − 52 = 160.5px, exactly the
 * marks of `components/usage`: the sheet's top stands at 48 + 220.5.
 */
export const EXACT_FIT: Phone = {
  width: 390,
  height: 664,
  work: 612.5,
  sheetTop: 268.5,
};

/**
 * A work area of 612.484375px. Chromium draws the sheet on its 1/64px grid,
 * so the drawn strip holds the same 160.5px, while the computed strip holds
 * 0.005625px less: the sheet's top stands at 48 + 0.36 × 612.484375.
 */
export const ROUNDED_FIT: Phone = {
  width: 390,
  height: 664,
  work: 612.484375,
  sheetTop: 268.494375,
};

/**
 * A phone state that draws a selection with the panel sheet open at its
 * first height: the selection by its accessible name, and the highlight
 * label at the selection's depth on its frame that counts as a mark. A
 * selected frame has its frame's label as its name tag.
 */
export interface SheetState {
  path: string;
  selection: string;
  frame?: true;
  label?: string;
}

/** The nested Action under the highlight, whose label below counts. */
export const NESTED: SheetState = {
  path: "design/canvas/layers/default/highlight-nested",
  selection: "Action selected, 107 by 26",
  label: "Action · secondary",
};

/** The states whose canvas pans the selection above the sheet. */
export const PANNED: readonly SheetState[] = [
  NESTED,
  {
    path: "design/canvas/layers/sheet",
    selection: "Action selected, 120 by 26",
  },
  {
    path: "design/canvas/browse/variant",
    selection: "Default · Light selected, 401 by 196",
    frame: true,
  },
  {
    path: "design/canvas/layers/components",
    selection: "Action selected, 107 by 26",
  },
  {
    path: "design/canvas/elements/path",
    selection: "section.example-toolbar selected, 350 by 128",
  },
  {
    path: "design/canvas/elements/path/actions",
    selection: "div.example-toolbar-actions selected, 324 by 58",
  },
  {
    path: "design/canvas/elements/unavailable",
    selection: "Toolbar selected, 350 by 128",
  },
  {
    path: "design/canvas/elements/hover",
    selection: "Action selected, 107 by 26",
  },
  {
    path: "design/canvas/elements/hover/nested",
    selection: "Toolbar selected, 350 by 128",
  },
];

/**
 * A selected frame whose marks stand 8px or more above the sheet at rest on
 * the catalogue's phone.
 */
export const USAGE: SheetState = {
  path: "design/canvas/components/usage",
  selection: "Default · Light selected, 234 by 114",
  frame: true,
};

/**
 * The states whose marks already stand 8px or more above the sheet at rest
 * on the catalogue's phone. A shorter phone pans them.
 */
export const AT_REST: readonly SheetState[] = [
  {
    path: "design/canvas/layers/default/loading-selected",
    selection: "Action selected, 112 by 30",
  },
  USAGE,
  {
    path: "design/canvas/layers/element/hover",
    selection: "a.firna-view selected, 112 by 30",
  },
  {
    path: "design/canvas/inspect/sections",
    selection: "Action selected, 112 by 30",
  },
];

/**
 * The second Action selected with the sheet closed, which stands for a tap
 * on the canvas, and which Close panel of `layers/sheet` opens. Its canvas
 * keeps the rest place.
 */
export const CLOSED_AT_REST: SheetState = {
  path: "design/canvas/inspect/selection/secondary",
  selection: "Action selected, 120 by 26",
};

/**
 * The failed story's states. Their marks need 239px: the selected frame's
 * label 19px above the frame, the frame's 192px, and the size tag 28px below
 * it. On the catalogue's phone the strip from the entry bar's bottom at
 * y 100 to 8px above the sheet holds 226.56px, so the marks do not fit. The
 * frame then moves up 13px, from its rest place, where the label's top is
 * at y 113, until the label's top meets the entry bar's bottom. The size
 * tag then ends at y 339, under the sheet's top at y 334.56. On the taller
 * phone the strip holds 240.96px, so the marks fit and take the least pan.
 */
export const STORIES: readonly SheetState[] = [
  "design/canvas/stories/failed",
  "design/canvas/stories/failed/inspect",
].map((path) => ({
  path,
  selection: "Expanded · Light selected, 360 by 192",
  frame: true,
}));
