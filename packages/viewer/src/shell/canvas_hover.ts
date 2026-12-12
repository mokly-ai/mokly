/**
 * What the hover outline shows at the pointer, under the
 * [hover rule](../../../../docs/protocol/mokly-viewer-element-selection.md#escape-and-hover):
 * what a click at that point would select, by the click's own rule,
 * `canvasClickSelection`, which also decides the shown tab and the
 * inspection's claim. So the outline shows in Inspect only, and under
 * Highlight components it follows the click: it shows the highlighted
 * component under the pointer and never an element. The hover adds its own
 * rules: it never shows in the compact layout, and not where a click would
 * keep the selection or select what is selected already, the same place of
 * an instance or the same element, because such a click changes nothing.
 * During a host's
 * [element pick](../../../../docs/protocol/mokly-viewer-element-host-features.md#element-pick),
 * in every tab, it shows the element under the pointer that the pick
 * offers, and the canvas's own outline shows during no host pick.
 *
 * A row of the Layers tree under the pointer shows what a press of the row
 * selects: the row's own copy, or the first copy before the frame's first
 * list settles with layers, or its element. Highlight components plays no part, because the
 * row's press ignores it. The row keeps the hover's own rules: no outline in
 * the compact layout, during a host pick, or over what is selected already.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import {
  canvasClickSelection,
  samePlace,
  type CanvasClickTarget,
} from "./canvas_click_selection.js";
import type { CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { ShellInspectionKind } from "./frame_inspection_types.js";
import type { FrameLayers } from "./frame_layers.js";

/** What a hover outline shows: an instance with its copy, or an element. */
export type CanvasHoverTarget = CanvasClickTarget;

/** Whether a target is selected already: the same place, or the same element. */
function sameSelection(
  target: CanvasHoverTarget,
  selected: CanvasSelected | undefined,
): boolean {
  if (selected?.frame !== target.frame) return false;
  return target.kind === "instance"
    ? selected.kind === "instance" && samePlace(target, selected)
    : selected.kind === "element" && selected.element === target.element;
}

/** The target of the hover outline at a frame's `hover` event, if any. */
export function canvasHoverTarget({
  claim,
  element,
  elementPick,
  frame,
  key,
  layers,
  mode,
  ranges,
  selected,
  wide,
}: {
  frame: string;
  /** The `key` of the frame's `hover` event. */
  key: string | null;
  /** The `element` of the frame's `hover` event, a session id. */
  element: number | undefined;
  selected: CanvasSelected | undefined;
  /** The frame's listed layers, from `listedElements`. */
  layers: FrameLayers | undefined;
  ranges: readonly ComponentRangeRecord[];
  /** The canvas mode of the shown tab. */
  mode: CanvasMode;
  /** Whether the canvas has the wide layout; a phone draws no hover. */
  wide: boolean;
  /** The kind of the inspection that owns the frames, if one does. */
  claim: ShellInspectionKind | undefined;
  /** Whether a host's element pick runs on the frame. */
  elementPick: boolean;
}): CanvasHoverTarget | undefined {
  if (!wide) return undefined;
  if (claim === "pick")
    return elementPick &&
      element !== undefined &&
      layers?.positions.has(element)
      ? { kind: "element", frame, element }
      : undefined;
  const target = canvasClickSelection({
    claim,
    element,
    frame,
    key,
    layers,
    mode,
    ranges,
    selected,
  });
  return target && !sameSelection(target, selected) ? target : undefined;
}

/**
 * The target of the hover outline of a Layers row: what a press of the row
 * selects, if the outline shows it. The row stands in Inspect, so another
 * tab, which hides the tree, draws none.
 */
export function rowHoverTarget({
  claim,
  layers,
  mode,
  row,
  selected,
  wide,
}: {
  /** What a press of the row selects: an instance with its copy, or an element. */
  row: CanvasHoverTarget;
  selected: CanvasSelected | undefined;
  /** The listed layers of the row's frame, which hold an element row's element. */
  layers: FrameLayers | undefined;
  mode: CanvasMode;
  wide: boolean;
  claim: ShellInspectionKind | undefined;
}): CanvasHoverTarget | undefined {
  if (!wide || mode !== "inspect" || claim === "pick") return undefined;
  if (row.kind === "element" && !layers?.positions.has(row.element))
    return undefined;
  return sameSelection(row, selected) ? undefined : row;
}
