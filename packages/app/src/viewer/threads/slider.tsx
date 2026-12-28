import { useRef, useState } from "react";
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
 * head, three rows, and the padding around them.
 */
const least = 44 + 3 * 27 + 16;

/** The share of the panel that has none kept: the rows' height, up to half. */
const starting = 0.5;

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

/** The CSS height of a share, inside the bounds that keep three rows. */
export function shareHeight(share: number): string {
  const whole = `(100dvh - ${outside}px)`;
  return `clamp(${least}px, ${whole} * ${share}, ${whole} - ${least}px)`;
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

/** The heights that a move of the slider starts from, in px. */
interface Heights {
  whole: number;
  /** The height of the panel as it is drawn. */
  panel: number;
  /** The least and the greatest height of the panel. */
  least: number;
  most: number;
}

function percent(height: number, whole: number): number {
  return Math.round((height / whole) * 100);
}

/** The slider's control, on the lower edge of the panel that it sizes. */
export function ThreadsSlider({
  panel,
  size,
}: {
  panel: RefObject<HTMLElement | null>;
  size: ThreadsShare;
}) {
  const { height: windowHeight } = useWindowDimensions();
  const drag = useRef<{ pointer: number; from: number; heights: Heights }>(
    undefined,
  );
  const moved = useRef<number>(undefined);
  const [dragging, setDragging] = useState(false);
  const whole = Math.max(1, windowHeight - outside);
  const most = Math.max(least, whole - least);
  const measure = (): Heights | undefined => {
    const drawn = panel.current?.offsetHeight;
    return drawn ? { whole, panel: drawn, least, most } : undefined;
  };
  const shareOf = (heights: Heights, height: number) =>
    Math.min(heights.most, Math.max(heights.least, height)) / heights.whole;
  const finish = (handle: HTMLElement, pointer: number) => {
    if (drag.current?.pointer !== pointer) return;
    drag.current = undefined;
    setDragging(false);
    if (handle.hasPointerCapture(pointer))
      handle.releasePointerCapture(pointer);
    if (moved.current !== undefined) size.keep(moved.current);
  };
  const now = percent(
    Math.min(most, Math.max(least, (size.share ?? starting) * whole)),
    whole,
  );
  return (
    <div
      className="fo-threads-slider"
      role="separator"
      aria-label={threadCopy.resize}
      aria-orientation="horizontal"
      aria-valuemin={percent(least, whole)}
      aria-valuemax={percent(most, whole)}
      aria-valuenow={now}
      aria-valuetext={`${now} percent`}
      title={threadCopy.resize}
      tabIndex={0}
      data-dragging={dragging ? "" : undefined}
      onDoubleClick={() => size.keep(undefined)}
      onKeyDown={(event) => {
        const heights = measure();
        if (!heights) return;
        const target = {
          ArrowUp: heights.panel - step,
          ArrowDown: heights.panel + step,
          Home: heights.least,
          End: heights.most,
        }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        size.keep(shareOf(heights, target));
      }}
      onPointerDown={(event) => {
        const heights = measure();
        if (!heights || !event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        drag.current = {
          pointer: event.pointerId,
          from: event.clientY,
          heights,
        };
        moved.current = undefined;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (active?.pointer !== event.pointerId) return;
        const height = active.heights.panel + event.clientY - active.from;
        moved.current = shareOf(active.heights, height);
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
