/**
 * The separator under the Layers tree, on the tree's lower hairline, which
 * splits Inspect's height between the tree and the details. One state holds
 * its bounds, which it measures from the tree's head and the split, the
 * tree's parent element, at the first render and at each size change of
 * the split and the head. The announced range, Home, End, and the drag read
 * that state; a key and a drag also read the drawn tree when they act.
 */

import { useLayoutEffect, useRef, useState, type RefObject } from "react";

import { STARTING_SHARE, type LayersSeparator } from "./layers-records.js";

/** The change of one arrow key press, in pixels. */
const STEP = 16;
/** The rows that the separator keeps below the tree's head. */
const MINIMUM_ROWS = 3;
/** The height of one row, as `layers-tree.css` draws it, in pixels. */
const ROW_HEIGHT = 24;
/** The rows region's bottom padding and the tree's hairline, in pixels. */
const TREE_END = 9;
/**
 * The height of the Selection section's head with its top padding, in
 * pixels, which the separator keeps below itself.
 */
const DETAILS_HEAD = 32;

/** The separator's bounds and the split's height, in pixels. */
interface SplitBounds {
  /** The split's height. */
  split: number;
  /** The least tree height: the head and three rows. */
  minimum: number;
  /** The greatest tree height: the split less the Selection head. */
  maximum: number;
}

/** The heights that a move of the separator reads, in pixels. */
interface SplitHeights extends SplitBounds {
  /** The tree's drawn height. */
  tree: number;
  /** The height that the share allows the tree. */
  cap: number;
}

/** The bounds of the drawn split, or none while it has no box. */
function measure(
  tree: HTMLElement | null,
  head: HTMLElement | null,
): SplitBounds | undefined {
  const split = tree?.parentElement?.clientHeight ?? 0;
  if (!tree || !head || split <= 0) return undefined;
  const maximum = Math.max(0, split - DETAILS_HEAD);
  const minimum = head.offsetHeight + MINIMUM_ROWS * ROW_HEIGHT + TREE_END;
  return { split, minimum: Math.min(minimum, maximum), maximum };
}

/** Whether two bounds are the same, so a size change keeps the state. */
function same(a: SplitBounds | undefined, b: SplitBounds | undefined) {
  return (
    a?.split === b?.split &&
    a?.minimum === b?.minimum &&
    a?.maximum === b?.maximum
  );
}

/**
 * The announced range and value in whole percent: the bounds round inward,
 * and the share's percent is clamped into the range. Without bounds, the
 * range is 0 to 100.
 */
function percents(bounds: SplitBounds | undefined, share: number) {
  const maximum = bounds
    ? Math.floor((bounds.maximum / bounds.split) * 100)
    : 100;
  const minimum = bounds
    ? Math.min(Math.ceil((bounds.minimum / bounds.split) * 100), maximum)
    : 0;
  const value = Math.min(maximum, Math.max(minimum, Math.round(share * 100)));
  return { minimum, maximum, value };
}

/**
 * The measured bounds of the separator, as one state: measured at the first
 * render and at each size change of the split and the head. The tree is the
 * separator's parent element: the tree's own ref is attached only after the
 * layout effects of its children, this one included.
 */
function useSplitBounds(
  handleRef: RefObject<HTMLDivElement | null>,
  headRef: RefObject<HTMLDivElement | null>,
): SplitBounds | undefined {
  const [bounds, setBounds] = useState<SplitBounds>();
  useLayoutEffect(() => {
    const tree = handleRef.current?.parentElement ?? null;
    const update = () => {
      const next = measure(tree, headRef.current);
      setBounds((current) => (same(current, next) ? current : next));
    };
    update();
    const split = tree?.parentElement;
    const head = headRef.current;
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    if (split) observer.observe(split);
    if (head) observer.observe(head);
    return () => observer.disconnect();
  }, [handleRef, headRef]);
  return bounds;
}

/**
 * The tree height that a move by `delta` pixels from the drawn tree asks
 * for, inside the bounds. A move up starts from the drawn tree. A move down
 * never lowers the share, so a tree whose open rows need less than its
 * share keeps that share until the move passes it.
 */
function moved(heights: SplitHeights, delta: number): number {
  const next =
    delta < 0
      ? heights.tree + delta
      : Math.max(heights.cap, heights.tree + delta);
  return Math.min(heights.maximum, Math.max(heights.minimum, next));
}

/**
 * The separator: a control that a drag with the primary pointer, Up and
 * Down by 16px, Home and End to its bounds, and a double click to the
 * starting share move; or, without `onShare` or in a static depiction, the
 * picture of its grip.
 */
export function LayersSeparatorHandle({
  headRef,
  interactive,
  separator,
  treeRef,
}: {
  headRef: RefObject<HTMLDivElement | null>;
  interactive: boolean;
  separator: LayersSeparator;
  treeRef: RefObject<HTMLElement | null>;
}) {
  const { onResizing, onShare, onShareCommit, onShareReset } = separator;
  const share = separator.share ?? STARTING_SHARE;
  const own = useRef<HTMLDivElement>(null);
  const bounds = useSplitBounds(own, headRef);
  const drag = useRef<
    { pointer: number; start: number; heights: SplitHeights } | undefined
  >(undefined);
  // The share of a drag that the host has not shown yet.
  const dragged = useRef(share);
  const [dragging, setDragging] = useState(false);
  if (!interactive || !onShare)
    return (
      <div
        aria-hidden="true"
        className="mbk-layers-separator mbk-reset"
        data-layers-separator=""
        ref={own}
      />
    );
  // A move reads the bounds of the state, or measures them where the split
  // has had no box yet, and the drawn tree.
  const heights = (): SplitHeights | undefined => {
    const current = bounds ?? measure(treeRef.current, headRef.current);
    const tree = treeRef.current;
    if (!current || !tree) return undefined;
    return { ...current, tree: tree.offsetHeight, cap: share * current.split };
  };
  const choose = (height: number, split: number) => {
    const next = height / split;
    onShare(next);
    onShareCommit?.(next);
  };
  const finish = (handle: HTMLDivElement, pointer: number) => {
    if (drag.current?.pointer !== pointer) return;
    drag.current = undefined;
    setDragging(false);
    onResizing?.(false);
    if (handle.hasPointerCapture(pointer))
      handle.releasePointerCapture(pointer);
    onShareCommit?.(dragged.current);
  };
  const range = percents(bounds, share);
  return (
    <div
      aria-label="Resize Layers"
      aria-orientation="horizontal"
      aria-valuemax={range.maximum}
      aria-valuemin={range.minimum}
      aria-valuenow={range.value}
      aria-valuetext={`${range.value} percent`}
      className="mbk-layers-separator mbk-reset"
      data-layers-dragging={dragging ? "" : undefined}
      data-layers-separator=""
      onDoubleClick={() => {
        if (onShareReset) onShareReset();
        else {
          onShare(STARTING_SHARE);
          onShareCommit?.(STARTING_SHARE);
        }
      }}
      onKeyDown={(event) => {
        const measured = heights();
        if (!measured) return;
        const targets: Record<string, number> = {
          ArrowDown: moved(measured, STEP),
          ArrowUp: moved(measured, -STEP),
          End: measured.maximum,
          Home: measured.minimum,
        };
        const target = targets[event.key];
        if (target === undefined) return;
        event.preventDefault();
        choose(target, measured.split);
      }}
      onLostPointerCapture={(event) =>
        finish(event.currentTarget, event.pointerId)
      }
      onPointerCancel={(event) => finish(event.currentTarget, event.pointerId)}
      onPointerDown={(event) => {
        const measured = heights();
        if (!measured || !event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        drag.current = {
          heights: measured,
          pointer: event.pointerId,
          start: event.clientY,
        };
        dragged.current = share;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        onResizing?.(true);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const height = moved(active.heights, event.clientY - active.start);
        dragged.current = height / active.heights.split;
        onShare(dragged.current);
      }}
      onPointerUp={(event) => finish(event.currentTarget, event.pointerId)}
      ref={own}
      role="separator"
      tabIndex={0}
      title="Drag to resize. Use arrow keys for precise control."
    />
  );
}
