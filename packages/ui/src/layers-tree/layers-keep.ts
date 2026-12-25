/**
 * The rule that keeps the marked row in view in the rows region. After each
 * change of the rows, and at each size change of the region or of the row
 * list, the tree brings the marked row into view with a row of room above
 * and below it, and its start into view sideways. It acts for a new mark,
 * which waits in `held-reveal.ts` until the region has a box, and for a
 * marked row that stood in view, so rows that join above it or a region that
 * shrinks keep it in view. It leaves the region where the reader scrolled it
 * away from the row, and where a disclosure that the reader made moved the
 * rows. With the same rows and the same size, nothing scrolls.
 */

import { useLayoutEffect, useRef, type RefObject } from "react";

import { useHeldReveal } from "../held-reveal/held-reveal.js";

import type { LayersTreeRow } from "./layers-records.js";
import { rowInView, scrollRowIntoView } from "./layers-scroll.js";

/** The room that the marked row keeps above and below it, one row. */
const ROOM = 24;

/** What the rule knows of the marked row. */
interface Kept {
  id: string;
  /**
   * Whether the row stood in view at its last place or the reader's last
   * scroll. A new mark counts as shown, so its first scroll brings it there.
   */
  shown: boolean;
  /**
   * The row's place and the region's size where the rule last saw them, none
   * while the row's first scroll waits for the region's box.
   */
  layout: string | undefined;
  /**
   * The region's scroll offsets after the rule's own last scroll, none once
   * the reader scrolled away from them.
   */
  scroll: string | undefined;
}

/** A region's scroll offsets, as one key. */
function offsets(box: HTMLElement): string {
  return `${box.scrollTop} ${box.scrollLeft}`;
}

/**
 * Keep the marked row of `rows` in view in the region. The returned
 * function notes a disclosure that the reader makes, so the next change of
 * the rows keeps the region still.
 */
export function useKeptMarkedRow(
  region: RefObject<HTMLDivElement | null>,
  list: RefObject<HTMLUListElement | null>,
  rows: readonly LayersTreeRow[],
): () => void {
  const kept = useRef<Kept>(undefined);
  const disclosed = useRef(false);
  const latest = useRef(rows);
  latest.current = rows;
  const reveal = useHeldReveal(region);

  /** The region, the marked row's element, and its depth, while both have a box. */
  const target = () => {
    const box = region.current;
    const marked = latest.current.findIndex((row) => row.marked);
    const item = list.current?.children.item(marked);
    const depth = latest.current[marked]?.depth ?? 0;
    if (!box || box.clientHeight <= 0 || !(item instanceof HTMLElement))
      return undefined;
    const layout = [
      item.offsetTop,
      item.offsetHeight,
      depth,
      box.clientHeight,
      box.clientWidth,
    ].join(" ");
    return { box, depth, item, layout };
  };

  /**
   * Bring the marked row into view where the rule asks for it. A disclosure
   * of the reader only notes where the row stands now.
   */
  const bring = (reader: boolean) => {
    const mark = kept.current;
    const now = target();
    if (mark === undefined || now === undefined) return;
    const unchanged = mark.layout === now.layout;
    mark.layout = now.layout;
    if (reader) {
      mark.shown = rowInView(now.box, now.item, now.depth);
      return;
    }
    if (!mark.shown || unchanged) return;
    scrollRowIntoView(now.box, now.item, now.depth, ROOM);
    mark.scroll = offsets(now.box);
  };

  const keep = (rowsChanged: boolean) => {
    let reader = rowsChanged && disclosed.current;
    if (rowsChanged) disclosed.current = false;
    const id = latest.current.find((row) => row.marked)?.id;
    if (id === undefined) {
      kept.current = undefined;
      reveal.cancel();
    } else if (kept.current?.id !== id) {
      kept.current = { id, shown: true, layout: undefined, scroll: undefined };
      reveal.request(() => bring(reader));
      // A disclosure acts on this change alone, not on a scroll that waits.
      reader = false;
    } else if (kept.current.layout !== undefined) bring(reader);
  };

  useLayoutEffect(() => keep(true), [rows]);
  useLayoutEffect(() => {
    const box = region.current;
    if (!box) return;
    // A scroll of the reader sets whether the row shows. The rule's own
    // scroll leaves the offsets where the rule put them, and it changes
    // nothing: during a height transition its event can read the next step's
    // height, which the next size change must still see as a change. A scroll
    // before the mark's first one, such as the region's return to its old
    // offsets as it shows, is not the reader's either.
    const onScroll = () => {
      const mark = kept.current;
      if (mark?.layout === undefined) return;
      const now = target();
      if (!now || mark.scroll === offsets(now.box)) return;
      mark.scroll = undefined;
      mark.shown = rowInView(now.box, now.item, now.depth);
    };
    box.addEventListener("scroll", onScroll, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => keep(false));
    observer?.observe(box);
    if (list.current) observer?.observe(list.current);
    return () => {
      box.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
    // The region and the list stay for the tree's life, and the rule reads
    // the rows through a ref.
  }, [region, list]);
  return () => {
    disclosed.current = true;
  };
}
