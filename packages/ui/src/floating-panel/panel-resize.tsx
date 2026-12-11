/**
 * The separator that resizes a floating panel on a desktop: the catalogue's
 * at its right edge, or the right panel's at its left edge.
 */

import { useRef } from "react";

/** The change of one arrow key press, in pixels. */
const STEP = 16;

/** The width callbacks of the separator. */
export interface ResizeActions {
  /**
   * Receives each width that a drag, a key, or a double click asks for,
   * before the host bounds it. Without it the separator is inert.
   */
  onWidth: ((width: number) => void) | undefined;
  /** Receives the width to keep once a drag, a key, or a double click ends. */
  onWidthCommit: ((width: number) => void) | undefined;
  /**
   * Receives a double click, which restores the starting width. With it the
   * host forgets the chosen width instead of receiving the starting width
   * through `onWidth` and `onWidthCommit`.
   */
  onWidthReset?: (() => void) | undefined;
  /** Receives `true` when a drag starts and `false` when it ends. */
  onResizing: ((resizing: boolean) => void) | undefined;
}

/** The panel that a separator resizes, which names its class and its mark. */
export type ResizePart = "nav" | "panel";

/**
 * The edge of its panel at which a separator stands. A drag or an arrow key
 * toward the canvas widens the panel.
 */
export type ResizeEdge = "left" | "right";

/**
 * The separator. A drag with the primary pointer captures it and resizes the
 * panel continuously; Left and Right move the edge by 16px, Home and End
 * choose the narrowest and the widest panel, and a double click restores the
 * starting width. A panel that is not operable draws only the picture of
 * its grip.
 */
export function PanelResize({
  actions,
  edge,
  label,
  maximum,
  minimum,
  operable,
  part,
  startingWidth,
  width,
}: {
  actions: ResizeActions;
  edge: ResizeEdge;
  /** The separator's accessible name. */
  label: string;
  /** The widest panel, in pixels. */
  maximum: number;
  /** The narrowest panel, in pixels. */
  minimum: number;
  /** Whether the separator is a control, or only the picture of its grip. */
  operable: boolean;
  part: ResizePart;
  /** The width that a double click restores, in pixels. */
  startingWidth: number;
  /** The panel width, in pixels. */
  width: number;
}) {
  const { onResizing, onWidth, onWidthCommit, onWidthReset } = actions;
  // The sign of a move to the right: a right edge follows the pointer, and
  // a left edge widens the panel as it moves to the left.
  const direction = edge === "right" ? 1 : -1;
  const drag = useRef<
    { pointer: number; start: number; width: number } | undefined
  >(undefined);
  // The width to keep: the shown width, or the bounded width of a drag that
  // the host has not shown yet.
  const currentWidth = useRef(width);
  currentWidth.current = width;
  const className = `mbk-${part}-resize mbk-reset`;
  const mark = { [`data-mokly-${part}-resize`]: "" };

  const finish = (handle: HTMLDivElement, pointer: number) => {
    if (drag.current?.pointer !== pointer) return;
    drag.current = undefined;
    onResizing?.(false);
    if (handle.hasPointerCapture(pointer))
      handle.releasePointerCapture(pointer);
    onWidthCommit?.(currentWidth.current);
  };
  if (!operable)
    return <div aria-hidden="true" className={className} {...mark} />;
  return (
    <div
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemax={maximum}
      aria-valuemin={minimum}
      aria-valuenow={width}
      aria-valuetext={`${width} pixels`}
      className={className}
      {...mark}
      onDoubleClick={() => {
        if (onWidthReset) {
          onWidthReset();
          return;
        }
        onWidth?.(startingWidth);
        onWidthCommit?.(startingWidth);
      }}
      onKeyDown={(event) => {
        if (!onWidth) return;
        let next: number | undefined;
        if (event.key === "ArrowLeft") next = width - STEP * direction;
        if (event.key === "ArrowRight") next = width + STEP * direction;
        if (event.key === "Home") next = minimum;
        if (event.key === "End") next = maximum;
        if (next === undefined) return;
        event.preventDefault();
        onWidth(next);
        onWidthCommit?.(next);
      }}
      onLostPointerCapture={(event) =>
        finish(event.currentTarget, event.pointerId)
      }
      onPointerCancel={(event) => finish(event.currentTarget, event.pointerId)}
      onPointerDown={(event) => {
        if (!onWidth || !event.isPrimary || event.button !== 0) return;
        event.preventDefault();
        drag.current = {
          pointer: event.pointerId,
          start: event.clientX,
          width,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        onResizing?.(true);
      }}
      onPointerMove={(event) => {
        const active = drag.current;
        if (!onWidth || active?.pointer !== event.pointerId) return;
        const next = active.width + (event.clientX - active.start) * direction;
        currentWidth.current = Math.round(
          Math.max(minimum, Math.min(maximum, next)),
        );
        onWidth(next);
      }}
      onPointerUp={(event) => finish(event.currentTarget, event.pointerId)}
      role="separator"
      tabIndex={0}
      title="Drag to resize. Use arrow keys for precise control."
    />
  );
}
