/**
 * The rules of the canvas selection for what the canvas shows, under the
 * canvas selection contract's "Clicks By Tab". In Inspect a click on a
 * frame selects, and the canvas draws every selection. The Browse tab acts
 * as the page: a click selects nothing, and the canvas draws only a selected
 * frame, so a component or an element selection that Inspect made stays
 * without a drawing. A compare mode, which shows in the Browse tab only,
 * selects nothing and draws no selection. Escape
 * and a click on the empty canvas act only on the selection that the canvas
 * draws: a click on the empty canvas clears it, and Escape steps it up one
 * level, so in the Browse tab both clear only a selected frame. On a variant
 * set, a frame's label selects its frame in the Browse tab and in Inspect.
 * Each host tab follows Inspect's rules where the entry has Inspect, so a
 * click selects as in Inspect while that host tab stays shown.
 */

import type { PanelStripTab, PanelTab } from "@mokly/ui/panel-tabs";

import type { CanvasSelected } from "./canvas_selection.js";
import { isShellTab } from "./host_tab.js";

/**
 * The rules that the canvas follows: those of a tab, or `compare` while it
 * shows a compare mode or a removed entry's previous version.
 */
export type CanvasMode = PanelTab | "compare";

/**
 * The mode of a shown tab: its own, and for a host tab Inspect's where the
 * entry has Inspect, and the Browse tab's otherwise.
 */
export function tabCanvasMode(
  tab: PanelStripTab,
  inspectable: boolean,
): PanelTab {
  if (isShellTab(tab)) return tab;
  return inspectable ? "inspect" : "browse";
}

/** Whether a click on a frame selects: only in Inspect. */
export function clickSelects(mode: CanvasMode): boolean {
  return mode === "inspect";
}

/** The selection that the canvas draws in a mode, if any. */
export function drawnSelection(
  mode: CanvasMode,
  selected: CanvasSelected | undefined,
): CanvasSelected | undefined {
  if (mode === "inspect") return selected;
  return mode === "browse" && selected?.kind === "frame" ? selected : undefined;
}

/**
 * Whether Escape or a click on the empty canvas acts on the selection: the
 * click clears it, and Escape steps it up one level.
 */
export function canvasClears(
  mode: CanvasMode,
  selected: CanvasSelected | undefined,
): boolean {
  return drawnSelection(mode, selected) !== undefined;
}

/** Whether a frame's label selects its frame of a variant set. */
export function frameLabelSelects(mode: CanvasMode): boolean {
  return mode !== "compare";
}
