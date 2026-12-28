/**
 * The pan of the compact layout's canvas above the panel sheet: where the
 * drawn marks of a selection stand, and the distance that moves them above
 * the sheet at its compact height. The marks are the selection's box with
 * its handles and tags, a selected frame's label, and the highlight labels,
 * which the compact canvas draws for its one frame, at the selection's
 * depth. Every length comes from the drawn page, so the pan follows the
 * entry bar, the sheet, and the tags at every phone height.
 */

import { canvasSelectionBoxes } from "@mokly/ui/canvas-selection";
import { compactSheetTop, compactSheetTopIn } from "@mokly/ui/floating-panel";
import { labelLayerBoxes, labelLayerDepth } from "@mokly/ui/highlight-label";

import type { CanvasSelected } from "./canvas_selection.js";
import { selectionDepth } from "./highlight_focus.js";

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

/**
 * The box of an element that shows, if it has one. The marks of a frame whose
 * size is not known yet have a box but do not show.
 */
function shownBox(element: Element | null): DOMRect | undefined {
  const box = element?.getBoundingClientRect();
  if (!element || !box || (box.width <= 0 && box.height <= 0)) return undefined;
  return getComputedStyle(element).visibility === "hidden" ? undefined : box;
}

/**
 * The parts that the pan measures, which the shell root keeps as refs of
 * the package parts: the entry bar, the right panel that is the panel sheet,
 * the drawn selection, the selected frame's label, and the highlight layer.
 */
export interface SheetPanParts {
  entryBar: Element | null;
  labelLayer: Element | null;
  panel: HTMLElement | null;
  selectedFrameLabel: Element | null;
  selection: Element | null;
}

/**
 * The extent of the drawn selection's marks on the compact canvas: the
 * selection with its handles and its tags; for a selected frame, also the
 * frame's label; and for an instance or an element, the highlight labels at
 * its depth, which stand over the one frame that the canvas shows. The
 * layer marks the selection whose depth its labels show, so the labels count
 * also where the selected copy's own label gives way to its name tag, and a
 * layer at another depth counts none. A selected frame's highlight labels
 * stand inside the frame, which clips them.
 */
function drawnSelectionMarks(
  parts: SheetPanParts,
  selected: CanvasSelected,
): SheetPanMarks | undefined {
  if (!shownBox(parts.selection) || !parts.selection) return undefined;
  const own = canvasSelectionBoxes(parts.selection);
  const label =
    selected.kind === "frame" ? shownBox(parts.selectedFrameLabel) : undefined;
  if (label) own.push(label);
  const depth = selectionDepth(selected);
  const atDepth =
    depth !== undefined &&
    parts.labelLayer !== null &&
    labelLayerDepth(parts.labelLayer) === depth;
  const layer =
    atDepth && parts.labelLayer ? labelLayerBoxes(parts.labelLayer) : [];
  const all = [...own, ...layer.map(({ box }) => box)];
  return {
    anchor: Math.min(...own.map((box) => box.top)),
    bottom: Math.max(...all.map((box) => box.bottom)),
    top: Math.min(...all.map((box) => box.top)),
  };
}

/**
 * What the pan places: the entry bar's bottom, the panel sheet's top at its
 * compact height, and the marks of the drawn selection; none while the
 * panel sheet is closed, or the bar or the selection does not show.
 */
export function measureSheetPan(
  parts: SheetPanParts,
  selected: CanvasSelected,
): SheetPanGeometry | undefined {
  const bar = shownBox(parts.entryBar);
  const marks = drawnSelectionMarks(parts, selected);
  if (!parts.panel || !shownBox(parts.panel) || !bar || !marks)
    return undefined;
  return {
    barBottom: bar.bottom,
    marks,
    sheetTop: compactSheetTop(parts.panel),
  };
}

/**
 * How far the middle of the canvas between the entry bar and the place of the
 * panel sheet, at its compact height, stands below the centre of the stage: a
 * distance below 0, because the sheet covers the centre. The stage fills the
 * area that the sheet covers, so the place is known before the sheet opens.
 */
export function sheetCentreOffset(
  entryBar: Element | null,
  stage: HTMLElement,
): number {
  const room = stage.getBoundingClientRect();
  const top = shownBox(entryBar)?.bottom ?? room.top;
  const bottom = Math.max(top, compactSheetTopIn(stage));
  return (top + bottom) / 2 - (room.top + room.height / 2);
}
