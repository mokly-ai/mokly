/**
 * The sideways scroll of the right panel's tab strip, for tabs that pass its
 * width. The strip marks each edge past which tabs stand, which the
 * stylesheet fades out over `STRIP_FADE`. One reveal serves every trigger: it
 * scrolls the least distance that shows a tab whole, clear of the fades, and
 * it measures boxes only, so it holds in either text direction. The strip
 * reveals the selected tab when it changes and when the strip shows or
 * changes its width. After a change of the tabs or of their widths, it
 * reveals a selected tab that showed whole before. So the reader's own
 * scroll that hides the tab holds until the next selection.
 */

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** The width of the fade at an edge past which tabs stand, in CSS pixels. */
const STRIP_FADE = 24;

/** The distance that counts as none, because a browser rounds an offset. */
const EDGE = 1;

/** Where an element starts and ends, from the left. */
interface Span {
  left: number;
  right: number;
}

/** What the strip knows of its selected tab. */
interface Kept {
  /** The strip's offset when it last kept the tab or noted a scroll. */
  offset: number;
  /** Whether the tab shows whole, or a scroll of the reader hides it. */
  shown: boolean;
  tab: Element | null;
  /** The strip's width when it last kept the tab, 0 while it has no box. */
  width: number;
}

/**
 * How far the tabs stand past the strip's left edge, as a distance of 0 or
 * less, and past its right edge, as one of 0 or more. These are also the
 * distances that the strip can scroll.
 */
function hiddenTabs(strip: HTMLElement): Span {
  const tabs = strip.querySelectorAll('[role="tab"]');
  const ends = [tabs[0], tabs[tabs.length - 1]].flatMap((tab) =>
    tab ? [tab.getBoundingClientRect()] : [],
  );
  const view = strip.getBoundingClientRect();
  return {
    left: Math.min(0, ...ends.map(({ left }) => left - view.left)),
    right: Math.max(0, ...ends.map(({ right }) => right - view.right)),
  };
}

/** Whether the strip stands at the end of its scroll range. */
function atEnd(strip: HTMLElement): boolean {
  const range = strip.scrollWidth - strip.clientWidth;
  return range - Math.abs(strip.scrollLeft) <= EDGE;
}

/** Mark each edge of the strip past which tabs stand. */
function markEdges(strip: HTMLElement): void {
  const hidden = hiddenTabs(strip);
  strip.toggleAttribute("data-fade-start", hidden.left < -EDGE);
  strip.toggleAttribute("data-fade-end", hidden.right > EDGE);
}

/**
 * The least distance to scroll toward the right that shows the tab whole,
 * with the fade's width between it and each edge past which tabs then still
 * stand. A tab wider than that room keeps its place while its label shows
 * clear of the fades, and else its label goes to the strip's centre.
 */
function revealDistance(strip: HTMLElement, tab: Element): number {
  const view = strip.getBoundingClientRect();
  const hidden = hiddenTabs(strip);
  const within = (distance: number) =>
    Math.min(Math.max(distance, hidden.left), hidden.right);
  // The distances that keep a box clear at the right edge, and at the left
  // one. At the end of the tabs an edge has no fade to clear.
  const clear = ({ left, right }: Span) => ({
    from: within(right + STRIP_FADE - view.right),
    to: within(left - STRIP_FADE - view.left),
  });
  const { from, to } = clear(tab.getBoundingClientRect());
  if (from <= to) return Math.min(Math.max(0, from), to);
  const label = (tab.firstElementChild ?? tab).getBoundingClientRect();
  const kept = clear(label);
  if (kept.from <= EDGE && kept.to >= -EDGE) return 0;
  return within((label.left + label.right - view.left - view.right) / 2);
}

/** Scroll the strip the least distance that shows the tab whole. */
function revealTab(strip: HTMLElement, tab: Element): void {
  const distance = revealDistance(strip, tab);
  if (Math.abs(distance) > EDGE) strip.scrollLeft += distance;
}

/** Note whether the selected tab shows whole at the strip's offset. */
function noteOffset(strip: HTMLElement, kept: Kept): void {
  kept.shown =
    kept.tab !== null && Math.abs(revealDistance(strip, kept.tab)) <= EDGE;
  kept.offset = strip.scrollLeft;
}

/**
 * Reveal the selected tab where it is new, where the strip shows or changed
 * its width, and where the tab showed whole before this change. A strip
 * without a box, as in a closed sheet, waits until it shows.
 */
function keepSelected(strip: HTMLElement, kept: Kept): void {
  const { width } = strip.getBoundingClientRect();
  const tab = strip.querySelector('[role="tab"][aria-selected="true"]');
  const due = kept.tab !== tab || kept.width !== width || kept.shown;
  kept.tab = tab;
  kept.width = width;
  if (width === 0) return;
  if (due) {
    if (tab) revealTab(strip, tab);
    noteOffset(strip, kept);
  } else if (atEnd(strip)) {
    // A strip whose tabs leave can end sooner, which moves it back to its
    // end. At another offset, a scroll of the reader still waits for its
    // event.
    kept.offset = strip.scrollLeft;
  }
  markEdges(strip);
}

/**
 * Keep the strip's scroll and its edge marks. `selected` is the selected
 * tab, and `tabs` names the strip's tabs, so the strip follows a change of
 * either. The returned function reveals the tab that a key focuses, as the
 * reader's own scroll does.
 */
export function useStripScroll(
  strip: RefObject<HTMLDivElement | null>,
  selected: string,
  tabs: string,
): (tab: Element) => void {
  const kept = useRef<Kept>({ offset: 0, shown: false, tab: null, width: 0 });
  const sizes = useRef<ResizeObserver>(undefined);
  // Before paint, so the strip first shows with the selected tab whole.
  useLayoutEffect(() => {
    if (strip.current) keepSelected(strip.current, kept.current);
  }, [strip, selected, tabs]);
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    // The event of a scroll that the reader did not make can come after the
    // strip kept its tab at that offset, so it leaves the note as it is.
    const scroll = () => {
      if (element.scrollLeft !== kept.current.offset)
        noteOffset(element, kept.current);
      markEdges(element);
    };
    element.addEventListener("scroll", scroll, { passive: true });
    if (typeof ResizeObserver === "undefined")
      return () => element.removeEventListener("scroll", scroll);
    // The strip's own width changes as the panel opens or changes width, and
    // a tab's width as its label's font loads.
    const resize = new ResizeObserver(() =>
      keepSelected(element, kept.current),
    );
    resize.observe(element);
    sizes.current = resize;
    return () => {
      sizes.current = undefined;
      resize.disconnect();
      element.removeEventListener("scroll", scroll);
    };
  }, [strip]);
  useEffect(() => {
    const observer = sizes.current;
    const shown = strip.current?.querySelectorAll('[role="tab"]') ?? [];
    for (const tab of shown) observer?.observe(tab);
    return () => {
      for (const tab of shown) observer?.unobserve(tab);
    };
  }, [strip, tabs]);
  return (tab) => {
    if (!strip.current) return;
    revealTab(strip.current, tab);
    noteOffset(strip.current, kept.current);
  };
}
