/**
 * The marks of a viewer root's state, which the stylesheets select on the
 * root: a separator that the reader drags, and the Canvas layout with the
 * widths of its floating panels. The standalone and the embedded root share
 * them.
 */

import type { CSSProperties } from "react";

/** The widths that a root in the Canvas layout gives its floating panels. */
interface CanvasWidths {
  /**
   * The catalogue's chosen width, in pixels. The root rounds it to whole
   * pixels as `--mbk-nav-width`, which the floating catalogue and the
   * canvas's start inset read.
   */
  navigationWidth?: number | undefined;
  /**
   * The right panel's width at and above the panel step, in pixels. The root
   * gives it unchanged as `--mbk-panel-width`, which the floating right panel
   * and the canvas's end inset read.
   */
  panelWidth?: number | undefined;
  /** The right panel's width from the resize control, in pixels. */
  resizedPanelWidth?: number | undefined;
}

/** The root's style that holds the widths of its floating panels. */
type CanvasWidthStyle = CSSProperties & {
  "--mbk-nav-width"?: string;
  "--mbk-panel-width"?: string;
  "--mbk-resized-panel-width"?: string;
};

/**
 * The attributes of a root in the Canvas layout: `data-canvas-layout`, and
 * each width that it gives its floating panels. A panel without one takes
 * its own width.
 */
export function canvasLayoutMarks(
  canvas: boolean,
  { navigationWidth, panelWidth, resizedPanelWidth }: CanvasWidths,
): { "data-canvas-layout"?: string; style?: CSSProperties } {
  if (!canvas) return {};
  const style: CanvasWidthStyle = {};
  if (navigationWidth !== undefined)
    style["--mbk-nav-width"] = `${Math.round(navigationWidth)}px`;
  if (panelWidth !== undefined) style["--mbk-panel-width"] = `${panelWidth}px`;
  else if (resizedPanelWidth !== undefined)
    style["--mbk-resized-panel-width"] = `${Math.round(resizedPanelWidth)}px`;
  return {
    "data-canvas-layout": "",
    ...(Object.keys(style).length === 0 ? {} : { style }),
  };
}

/** The separator that the reader drags: the navigation's or the panel's. */
export type ShellResizing = "navigation" | "panel";

/** The state of a viewer root that its class list marks. */
export interface RootMarks {
  /** The separator that the reader drags. */
  resizing?: ShellResizing | undefined;
}

/** The class of each drag, which the stylesheet of its separator selects. */
const RESIZING_CLASS = {
  navigation: "mbk-nav-resizing",
  panel: "mbk-panel-resizing",
} as const satisfies Record<ShellResizing, string>;

/**
 * The class list of a viewer root: its own classes, the marks of its state,
 * then the reset class.
 */
export function rootClassName(
  classes: string,
  { resizing }: RootMarks,
): string {
  return [
    classes,
    resizing === undefined ? undefined : RESIZING_CLASS[resizing],
    "mbk-reset",
  ]
    .filter((name): name is string => name !== undefined)
    .join(" ");
}
