import { useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useWindowDimensions } from "react-native";

import { deviceStorage } from "../../device-storage";

import { threadCopy } from "./copy";

/**
 * The slider between the Threads panel and the catalogue under it, a
 * separator with the keys, the double-click and the grip of the package's
 * separator of Layers. The height of the threads is a share of the left
 * panel's tallest height, which this device keeps. Without a share the panel
 * takes the height of its rows, at most half.
 */

/** The change of one arrow key press, in px. */
const step = 16;

/** What the canvas keeps clear of the left panel, above and below, in px. */
const outside = 64;

/**
 * The least height of each part, in px, as `viewer-threads.css` draws it: the
 * head, three rows, and the padding around them. A panel with fewer rows is
 * at least as high as its rows.
 */
const least = 44 + 3 * 27 + 16;

/** The browser storage key of the share. */
const shareKey = "mokly.threads-share";

/** The kept share, or nothing where this device keeps none that is one. */
function keptShare(): number | undefined {
  try {
    const share = Number(deviceStorage()?.getItem(shareKey) ?? Number.NaN);
    return share > 0 && share < 1 ? share : undefined;
  } catch {
    return undefined;
  }
}

function keepShare(share: number | undefined): void {
  try {
    const storage = deviceStorage();
    if (share === undefined) storage?.removeItem(shareKey);
    else storage?.setItem(shareKey, String(share));
  } catch {
    // A full or refused storage only forgets the height.
  }
}

/** The heights of the panel, in px, as the page draws it. */
interface Drawn {
  panel: number;
  /** The head and every row, which the panel takes without a share. */
  rows: number;
}

/** The least height of a panel, which its rows can be under. */
function leastOf(drawn: Drawn | undefined): number {
  return Math.min(least, drawn?.rows ?? least);
}

/**
 * Measure the panel after each draw that can change its height: `rows` stands
 * for what its rows draw, and `share` for the height that the reader chose.
 */
export function useDrawnPanel(
  panel: RefObject<HTMLElement | null>,
  list: RefObject<HTMLElement | null>,
  { rows: content, share }: { rows: unknown; share: number | undefined },
): Drawn | undefined {
  const { width, height: windowHeight } = useWindowDimensions();
  const [drawn, setDrawn] = useState<Drawn>();
  useLayoutEffect(() => {
    if (!panel.current || !list.current) return;
    const height = panel.current.offsetHeight;
    const head =
      list.current.getBoundingClientRect().top -
      panel.current.getBoundingClientRect().top;
    const rows = Math.round(head) + list.current.scrollHeight;
    if (height === 0) return;
    setDrawn((held) =>
      held?.panel === height && held.rows === rows
        ? held
        : { panel: height, rows },
    );
  }, [panel, list, content, share, width, windowHeight]);
  return drawn;
}

/** The CSS height of a share, inside the bounds of the two parts. */
export function shareHeight(share: number, drawn: Drawn | undefined): string {
  const whole = `(100dvh - ${outside}px)`;
  return `clamp(${leastOf(drawn)}px, ${whole} * ${share}, ${whole} - ${least}px)`;
}

/** The share that the reader chose, and the way to change it. */
export interface ThreadsShare {
  share: number | undefined;
  /** Show a share, such as one of a drag. */
  show: (share: number | undefined) => void;
  /** Keep a share on this device, or forget the kept one. */
  keep: (share: number | undefined) => void;
}

export function useThreadsShare(): ThreadsShare {
  const [share, show] = useState(keptShare);
  const keep = (next: number | undefined) => {
    show(next);
    keepShare(next);
  };
  return { share, show, keep };
}

function percent(height: number, whole: number): number {
  return Math.round((height / whole) * 100);
}

/**
 * The slider's control, on the lower edge of the panel that it sizes. A move
 * starts at the height that the page draws then, because a change of the rows
 * can move the bound under a kept share after the last measure.
 */
export function ThreadsSlider({
  panel,
  drawn,
  size,
}: {
  panel: RefObject<HTMLElement | null>;
  drawn: Drawn | undefined;
  size: ThreadsShare;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const drag = useRef<{ pointer: number; from: number; height: number }>(
    undefined,
  );
  const moved = useRef<number>(undefined);
  const [dragging, setDragging] = useState(false);
  const whole = Math.max(1, windowHeight - outside);
  const lowest = leastOf(drawn);
  const most = Math.max(lowest, whole - least);
  const bounded = (height: number) => Math.min(most, Math.max(lowest, height));
  const finish = (handle: HTMLElement, pointer: number) => {
    if (drag.current?.pointer !== pointer) return;
    drag.current = undefined;
    setDragging(false);
    if (handle.hasPointerCapture(pointer))
      handle.releasePointerCapture(pointer);
    if (moved.current !== undefined) size.keep(moved.current);
  };
  const height =
    size.share === undefined ? (drawn?.panel ?? lowest) : size.share * whole;
  const now = percent(bounded(height), whole);
  return (
    <div
      className="fo-threads-slider"
      role="separator"
      aria-label={threadCopy.resize}
      aria-orientation="horizontal"
      aria-valuemin={percent(lowest, whole)}
      aria-valuemax={percent(most, whole)}
      aria-valuenow={now}
      aria-valuetext={`${now} percent`}
      title={threadCopy.resize}
      tabIndex={0}
      data-dragging={dragging ? "" : undefined}
      onDoubleClick={() => size.keep(undefined)}
      onKeyDown={(event) => {
        if (!panel.current) return;
        const current = panel.current.offsetHeight;
        const target = {
          ArrowUp: current - step,
          ArrowDown: current + step,
          Home: lowest,
          End: most,
        }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        // A key at a bound moves nothing, so the panel still follows its rows.
        const height = bounded(target);
        if (Math.round(height) !== current) size.keep(height / whole);
      }}
      onPointerDown={(event) => {
        if (!panel.current || !event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        drag.current = {
          pointer: event.pointerId,
          from: event.clientY,
          height: panel.current.offsetHeight,
        };
        moved.current = undefined;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const height = active.height + event.clientY - active.from;
        moved.current = bounded(height) / whole;
        size.show(moved.current);
      }}
      onPointerUp={(event) => finish(event.currentTarget, event.pointerId)}
      onPointerCancel={(event) => finish(event.currentTarget, event.pointerId)}
      onLostPointerCapture={(event) =>
        finish(event.currentTarget, event.pointerId)
      }
    />
  );
}
