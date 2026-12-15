/** The separator that resizes the catalogue column on a desktop. */

import {
  PanelResize,
  type ResizeActions,
} from "../floating-panel/panel-resize.js";

export type { ResizeActions } from "../floating-panel/panel-resize.js";

/** The narrowest column, in pixels. */
const MINIMUM_WIDTH = 192;
/**
 * The column width that a double click restores by default, in pixels: the
 * catalogue's starting width from the 73.75rem panel step up.
 */
export const STARTING_WIDTH = 252;

/**
 * The column's separator at its right edge, named `Resize navigation panel`.
 * A column that is not operable draws only the picture of its grip.
 */
export function ResizeHandle({
  actions,
  controls,
  maximum,
  operable,
  startingWidth = STARTING_WIDTH,
  width,
}: {
  actions: ResizeActions;
  /** The id of the column. */
  controls: string;
  /** The widest column, in pixels. */
  maximum: number;
  /** Whether the separator is a control, or only the picture of its grip. */
  operable: boolean;
  /** The width that a double click restores, in pixels. */
  startingWidth?: number | undefined;
  /** The column width, in pixels. */
  width: number;
}) {
  return (
    <PanelResize
      actions={actions}
      controls={controls}
      edge="right"
      label="Resize navigation panel"
      maximum={maximum}
      minimum={MINIMUM_WIDTH}
      operable={operable}
      part="nav"
      startingWidth={startingWidth}
      width={width}
    />
  );
}
