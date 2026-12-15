/**
 * The sideways scroll of the right panel's tab strip, for tabs that pass its
 * width. The strip marks each edge past which tabs stand, which the
 * stylesheet fades out over `STRIP_FADE`, and it scrolls the least distance
 * that shows the selected tab whole, clear of the fade, when the selected
 * tab changes and when the strip shows or changes its width, such as when
 * the panel opens or the panel step narrows it. Between these the reader's
 * own scroll holds.
 */

import { useEffect, useLayoutEffect, type RefObject } from "react";

/** The width of the fade at an edge past which tabs stand, in CSS pixels. */
const STRIP_FADE = 24;

/** The distance under which the strip counts as scrolled to an edge. */
const EDGE = 0.5;

/** Mark each edge of the strip past which tabs stand. */
function markEdges(strip: HTMLElement): void {
  const range = strip.scrollWidth - strip.clientWidth;
  strip.toggleAttribute("data-fade-start", strip.scrollLeft > EDGE);
  strip.toggleAttribute("data-fade-end", strip.scrollLeft < range - EDGE);
}

/**
 * Scroll the least distance that shows the selected tab whole, with the
 * fade's width between it and each edge past which tabs still stand.
 */
function revealSelected(strip: HTMLElement): void {
  const tab = strip.querySelector<HTMLElement>('[aria-selected="true"]');
  if (!tab || strip.clientWidth === 0) return;
  const left = strip.scrollLeft;
  const shown = tab.getBoundingClientRect();
  const start = shown.left - strip.getBoundingClientRect().left + left;
  const end = start + shown.width;
  let next = left;
  if (start - STRIP_FADE < left) next = start - STRIP_FADE;
  else if (end + STRIP_FADE > left + strip.clientWidth)
    next = end + STRIP_FADE - strip.clientWidth;
  const range = Math.max(strip.scrollWidth - strip.clientWidth, 0);
  next = Math.min(Math.max(next, 0), range);
  if (Math.abs(next - left) > EDGE) strip.scrollLeft = next;
}

/**
 * Keep the strip's scroll and its edge marks. `selected` is the selected
 * tab, and `tabs` names the strip's tabs, so their marks follow a change of
 * the list.
 */
export function useStripScroll(
  strip: RefObject<HTMLDivElement | null>,
  selected: string,
  tabs: string,
): void {
  // Before paint, so the strip first shows with the selected tab whole.
  useLayoutEffect(() => {
    const element = strip.current;
    if (!element) return;
    revealSelected(element);
    markEdges(element);
  }, [strip, selected]);
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const scroll = () => markEdges(element);
    element.addEventListener("scroll", scroll, { passive: true });
    markEdges(element);
    if (typeof ResizeObserver === "undefined")
      return () => element.removeEventListener("scroll", scroll);
    let width = element.clientWidth;
    // The strip's own width changes as the panel opens or changes width, and
    // a tab's width as its label's font loads.
    const resize = new ResizeObserver(() => {
      if (element.clientWidth !== width) {
        width = element.clientWidth;
        revealSelected(element);
      }
      markEdges(element);
    });
    resize.observe(element);
    for (const tab of element.children) resize.observe(tab);
    return () => {
      resize.disconnect();
      element.removeEventListener("scroll", scroll);
    };
  }, [strip, tabs]);
}
