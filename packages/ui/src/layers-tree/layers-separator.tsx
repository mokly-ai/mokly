/**
 * The separator under the Layers tree, on the tree's lower hairline, which
 * splits Inspect's height between the tree and the details. It measures the
 * tree, the tree's head, and the split, the tree's parent element, at each
 * drag, key, and double click.
 */

import { useRef, useState, type RefObject } from "react";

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

/** The heights that a move of the separator reads, in pixels. */
interface SplitHeights {
  /** The split's height. */
  split: number;
  /** The tree's drawn height. */
  tree: number;
  /** The height that the share allows the tree. */
  cap: number;
  minimum: number;
  maximum: number;
}

function measure(
  tree: HTMLElement | null,
  head: HTMLElement | null,
  share: number,
): SplitHeights | undefined {
  const split = tree?.parentElement?.clientHeight ?? 0;
  if (!tree || !head || split <= 0) return undefined;
  const maximum = Math.max(0, split - DETAILS_HEAD);
  const minimum = head.offsetHeight + MINIMUM_ROWS * ROW_HEIGHT + TREE_END;
  return {
    split,
    tree: tree.offsetHeight,
    cap: share * split,
    minimum: Math.min(minimum, maximum),
    maximum,
  };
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
      />
    );
  const heights = () => measure(treeRef.current, headRef.current, share);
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
  const percent = Math.round(share * 100);
  return (
    <div
      aria-label="Resize Layers"
      aria-orientation="horizontal"
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      aria-valuetext={`${percent} percent`}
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
      role="separator"
      tabIndex={0}
      title="Drag to resize. Use arrow keys for precise control."
    />
  );
}
