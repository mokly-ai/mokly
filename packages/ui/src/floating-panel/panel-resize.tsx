/**
 * The separator that resizes a floating panel on a desktop: the catalogue's
 * at its right edge, or the right panel's at its left edge.
 */

import { usePanelDrag } from "./panel-drag.js";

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
 * panel continuously, as `usePanelDrag` gives; Left and Right move the edge by 16px, Home and End
 * choose the narrowest and the widest panel, and a double click restores the
 * starting width. A panel that is not operable, or whose bounds leave no
 * range, draws only the picture of its grip. The separator names the panel
 * that it resizes through `aria-controls`.
 */
export function PanelResize({
  actions,
  controls,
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
  /** The id of the panel that the separator resizes. */
  controls: string;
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
  const { onWidth, onWidthCommit, onWidthReset } = actions;
  // The sign of a move to the right: a right edge follows the pointer, and
  // a left edge widens the panel as it moves to the left.
  const direction = edge === "right" ? 1 : -1;
  // Bounds that leave no range, such as in a narrow embedded viewer, make
  // the separator a picture, because no key or drag could change the width.
  const resizable = operable && maximum > minimum;
  const dragHandlers = usePanelDrag({
    actions,
    direction,
    maximum,
    minimum,
    operable: resizable,
    width,
  });
  const className = `mbk-${part}-resize mbk-reset`;
  const mark = { [`data-mokly-${part}-resize`]: "" };

  if (!resizable)
    return <div aria-hidden="true" className={className} {...mark} />;
  return (
    <div
      aria-controls={controls}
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
      {...dragHandlers}
      role="separator"
      tabIndex={0}
      title="Drag to resize. Use arrow keys for precise control."
    />
  );
}
