/**
 * The pan of the compact layout's canvas above the panel sheet: where the
 * drawn marks of a selection stand, and the distance that moves them above
 * the sheet at its compact height. The marks are the selection's box with
 * its handles and tags, a selected frame's label, and the highlight labels,
 * which the compact canvas draws for its one frame, at the selection's
 * depth. Every length comes from the drawn page, so the pan follows the
 * entry bar, the sheet, and the tags at every phone height.
 */

import { compactSheetTop } from "@mokly/ui/floating-panel";

/** The gap that the pan leaves between the lowest mark and the sheet. */
const SHEET_PAN_GAP = 8;

/**
 * Marks that fill the strip to within this distance still fit: layout
 * places each edge on a grid of a fraction of a pixel.
 */
const FIT_TOLERANCE = 0.05;

/** The vertical extent of a selection's marks, in CSS pixels from the viewport's top. */
export interface SheetPanMarks {
  /** The top of the highest mark. */
  top: number;
  /** The bottom of the lowest mark. */
  bottom: number;
  /**
   * The top of the selection's own marks: its name tag, or a selected
   * frame's label, which a selection that does not fit brings to the bar.
   */
  anchor: number;
}

/** What the pan places, in CSS pixels from the viewport's top. */
export interface SheetPanGeometry {
  /** The bottom of the entry bar, the top of the strip. */
  barBottom: number;
  /** The top of the panel sheet at its compact height. */
  sheetTop: number;
  marks: SheetPanMarks;
}

/**
 * The distance that the canvas moves down, or up where it is below 0, to
 * place a selection's marks above the panel sheet. Marks that fit between
 * the bar's bottom and 8px above the compact sheet move the least distance
 * that puts them there, and stay where they already stand there. Marks that
 * do not fit move until their own top meets the bar's bottom. The canvas
 * draws its section on whole pixels, so the distance is whole too: a move up
 * rounds up, so the gap stays 8px or more, and a move down rounds down the
 * page, so no mark that the bar should clear passes under it.
 */
export function sheetPanDistance({
  barBottom,
  marks,
  sheetTop,
}: SheetPanGeometry): number {
  const limit = sheetTop - SHEET_PAN_GAP;
  if (marks.bottom - marks.top > limit - barBottom + FIT_TOLERANCE)
    return Math.ceil(barBottom - marks.anchor);
  if (marks.top < barBottom - FIT_TOLERANCE)
    return Math.ceil(barBottom - marks.top);
  if (marks.bottom > limit + FIT_TOLERANCE)
    return Math.floor(limit - marks.bottom);
  return 0;
}

/** The box of an element that shows, if it has one. */
function shownBox(element: Element): DOMRect | undefined {
  const box = element.getBoundingClientRect();
  return box.width > 0 || box.height > 0 ? box : undefined;
}

/** The boxes of the elements that show among some. */
function shownBoxes(elements: Iterable<Element>): DOMRect[] {
  return [...elements].flatMap((element) => {
    const box = shownBox(element);
    return box ? [box] : [];
  });
}

/** The first element of a kind under a root that shows. */
function shown(root: ParentNode, selector: string): Element | undefined {
  return [...root.querySelectorAll(selector)].find(
    (element) => shownBox(element) !== undefined,
  );
}

/**
 * The extent of the drawn selection's marks on the compact canvas: the
 * selection with its handles and its tags; for a selected frame, also the
 * frame's label; and for an instance, the highlight labels, which stand
 * over the one frame that the canvas shows.
 */
function drawnSelectionMarks(root: ParentNode): SheetPanMarks | undefined {
  const selection = shown(root, "[data-canvas-selection]");
  if (!selection) return undefined;
  const own = shownBoxes([selection, ...selection.querySelectorAll("*")]);
  const frame =
    selection.getAttribute("data-canvas-selection") === "frame"
      ? selection.closest("[data-canvas-frame]")
      : null;
  const label = frame?.querySelector(":scope > figcaption");
  if (label) own.push(...shownBoxes([label]));
  const labels = frame
    ? []
    : shownBoxes(
        root.querySelectorAll("[data-mokly-label-layer] [data-instance-key]"),
      );
  const all = [...own, ...labels];
  return {
    anchor: Math.min(...own.map((box) => box.top)),
    bottom: Math.max(...all.map((box) => box.bottom)),
    top: Math.min(...all.map((box) => box.top)),
  };
}

/**
 * What the pan places in a shell root: the entry bar's bottom, the panel
 * sheet's top at its compact height, and the drawn selection's marks; none
 * while the panel sheet is closed, or the bar or the selection does not show.
 */
export function measureSheetPan(
  root: ParentNode,
): SheetPanGeometry | undefined {
  const sheet = root.querySelector('[data-floating-panel="right"]');
  const bar = shown(root, "[data-entry-bar]");
  const marks = drawnSelectionMarks(root);
  if (!(sheet instanceof HTMLElement) || !shownBox(sheet) || !bar || !marks)
    return undefined;
  return {
    barBottom: bar.getBoundingClientRect().bottom,
    marks,
    sheetTop: compactSheetTop(sheet),
  };
}
