/**
 * The marks of a viewer root's state, which the stylesheets select on the
 * root: a separator that the reader drags, and the Canvas layout with the
 * widths of the catalogue and the right panel. The standalone and the embedded root share them.
 */

import type { CSSProperties } from "react";

/** The widths of the floating panels that a root states, in pixels. */
export interface PanelWidths {
  /** The catalogue's width, or none for the stylesheet's starting width. */
  navigation: number | undefined;
  /** The right panel's width, or none for the stylesheet's starting width. */
  panel: number | undefined;
}

/**
 * The attributes of a root in the Canvas layout: `data-canvas-layout`, the
 * catalogue's chosen width as `--mbk-nav-width`, which the floating
 * catalogue and the canvas's start inset read, and the right panel's as
 * `--mbk-panel-width`, which the right panel and the canvas's end inset read.
 */
export function canvasLayoutMarks(
  canvas: boolean,
  { navigation, panel }: PanelWidths,
): { "data-canvas-layout"?: string; style?: CSSProperties } {
  if (!canvas) return {};
  const style: Record<string, string> = {};
  if (navigation !== undefined)
    style["--mbk-nav-width"] = `${Math.round(navigation)}px`;
  if (panel !== undefined)
    style["--mbk-panel-width"] = `${Math.round(panel)}px`;
  return {
    "data-canvas-layout": "",
    ...(Object.keys(style).length === 0
      ? {}
      : { style: style as CSSProperties }),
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
