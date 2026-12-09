/**
 * The scroll of a row into view inside the rows' region only. A native
 * `scrollIntoView` also scrolls every ancestor scroller, the host's page
 * included, so the tree moves the region's own scroll offsets.
 */

import { ROOT_INSET, rowStart } from "./layer-row.js";

/**
 * The room after a row's start that a sideways scroll keeps in view, in
 * pixels: the disclosure, the glyph, and the first letters of the name.
 */
const START_ROOM = 48;

/**
 * Scroll the region the least distance that brings the row, with `margin`
 * above and below it, into view, and its start into view when the region
 * scrolls sideways. The region is the offset parent of its rows.
 */
export function scrollRowIntoView(
  region: HTMLElement,
  row: HTMLElement,
  depth: number,
  margin: number,
): void {
  const top = row.offsetTop - margin;
  const bottom = row.offsetTop + row.offsetHeight + margin;
  if (top < region.scrollTop) region.scrollTop = Math.max(0, top);
  else if (bottom > region.scrollTop + region.clientHeight)
    region.scrollTop = bottom - region.clientHeight;
  const left = rowStart(depth) - ROOT_INSET;
  if (
    left < region.scrollLeft ||
    left + ROOT_INSET + START_ROOM > region.scrollLeft + region.clientWidth
  )
    region.scrollLeft = Math.max(0, left);
}
