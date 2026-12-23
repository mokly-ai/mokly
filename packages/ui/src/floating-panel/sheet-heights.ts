/**
 * The two heights of a bottom sheet, as parts of the height of the area that
 * it covers, which `floating-panel.css` draws: 64% at its compact height and
 * 88% expanded. The sheet's bottom stands at the area's bottom.
 */

/** The compact height of a sheet, as a part of the area's height. */
export const SHEET_COMPACT = 0.64;

/** The expanded height of a sheet, as a part of the area's height. */
export const SHEET_EXPANDED = 0.88;

/**
 * Where the top of a sheet stands at its compact height, in CSS pixels from
 * the viewport's top, whatever its height now: also while it is expanded,
 * dragged, or on its way between the two heights. The area that the sheet
 * covers is its offset parent; without one, the sheet's own top stands.
 */
export function compactSheetTop(sheet: HTMLElement): number {
  const area = sheet.offsetParent;
  if (!(area instanceof HTMLElement)) return sheet.getBoundingClientRect().top;
  return compactSheetTopIn(area);
}

/**
 * Where the top of a sheet over an area stands at its compact height, in CSS
 * pixels from the viewport's top, also while the sheet is closed.
 */
export function compactSheetTopIn(area: HTMLElement): number {
  const bottom =
    area.getBoundingClientRect().top + area.clientTop + area.clientHeight;
  return bottom - area.clientHeight * SHEET_COMPACT;
}
