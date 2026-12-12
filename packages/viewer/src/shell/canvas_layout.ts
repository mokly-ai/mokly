/**
 * The layouts of the shell's canvas: the wide layout at and above its layout
 * breakpoint, where the panels float over the canvas, and the compact layout
 * below it, which shows one frame. The panel step narrows the floating
 * panels below 1180px.
 */

import { useSyncExternalStore } from "react";

import { NARROW_PANELS, NARROW_SHELL } from "./layout_breakpoint.js";

/** The catalogue's starting widths, from the panel step up and below it. */
const STARTING_NAVIGATION_WIDTH = { narrow: 224, wide: 252 } as const;
/** The right panel's starting widths, from the panel step up and below it. */
const STARTING_PANEL_WIDTH = { narrow: 284, wide: 312 } as const;

function media(query: string): MediaQueryList | undefined {
  return typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
    ? undefined
    : window.matchMedia(query);
}

/** Whether a query matches, kept current; a render without a window says no. */
function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = media(query);
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    () => media(query)?.matches ?? false,
    () => false,
  );
}

/**
 * Whether the shell is at least 900px wide, kept current while it resizes.
 * A render without a window, such as a server render, is wide.
 */
export function useCanvasLayout(): boolean {
  return !useMedia(NARROW_SHELL);
}

/**
 * Whether the shell draws the compact layout now, narrower than 900px. Code
 * outside a render reads it; a render reads `useCanvasLayout`.
 */
export function inCompactLayout(): boolean {
  return media(NARROW_SHELL)?.matches ?? false;
}

/**
 * The catalogue's starting width: 252px, or 224px while the shell is
 * narrower than the 1180px panel step.
 */
export function useStartingNavigationWidth(): number {
  return useMedia(NARROW_PANELS)
    ? STARTING_NAVIGATION_WIDTH.narrow
    : STARTING_NAVIGATION_WIDTH.wide;
}

/**
 * The right panel's starting width: 312px, or 284px while the shell is
 * narrower than the 1180px panel step.
 */
export function useStartingPanelWidth(): number {
  return useMedia(NARROW_PANELS)
    ? STARTING_PANEL_WIDTH.narrow
    : STARTING_PANEL_WIDTH.wide;
}
