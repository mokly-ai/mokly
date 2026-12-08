/**
 * What the hover outline shows at the pointer, under the
 * [hover rule](../../../../docs/protocol/mokly-viewer-element-selection.md#escape-and-hover):
 * what a click at that point would select, by the click's own rule,
 * `canvasClickSelection`, with the copy of `clickCopy`. The outline shows in
 * Inspect only, never in the compact layout, and not where a click would
 * keep the selection or select what is selected already, because such a
 * click changes nothing. Under Highlight components, it follows the click,
 * so it shows the highlighted component under the pointer and never an
 * element. During a host's
 * [element pick](../../../../docs/protocol/mokly-viewer-element-host-features.md#element-pick),
 * in every tab, it shows the element under the pointer that the pick
 * offers, and the canvas's own outline shows during no host pick.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { canvasClickSelection } from "./canvas_click_selection.js";
import { clickSelects, type CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { ShellInspectionKind } from "./frame_inspection_types.js";

/** What a hover outline shows: an instance with its copy, or an element. */
export type CanvasHoverTarget = Extract<
  CanvasSelected,
  { kind: "instance" | "element" }
>;

/** Whether two selections name the same frame, instance copy, or element. */
function sameSelection(
  left: CanvasSelected | undefined,
  right: CanvasSelected | undefined,
): boolean {
  if (!left || !right) return left === right;
  if (left.kind !== right.kind || left.frame !== right.frame) return false;
  if (left.kind === "instance")
    return (
      right.kind === "instance" &&
      left.key === right.key &&
      left.copy === right.copy
    );
  return (
    left.kind !== "element" ||
    (right.kind === "element" && left.element === right.element)
  );
}

/** The target of the hover outline at a frame's `hover` event, if any. */
export function canvasHoverTarget({
  claim,
  element,
  elementPick,
  frame,
  key,
  map,
  mode,
  ranges,
  selected,
  wide,
}: {
  frame: string;
  /** The `key` of the frame's `hover` event. */
  key: string | null;
  /** The `element` of the frame's `hover` event. */
  element: number | undefined;
  selected: CanvasSelected | undefined;
  /** The frame's checked map, from `checkedElements`. */
  map: ElementMapV1 | undefined;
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
    return elementPick && element !== undefined && map?.rows[element]
      ? { kind: "element", frame, element }
      : undefined;
  if (!clickSelects(mode)) return undefined;
  const target = canvasClickSelection({
    frame,
    selected,
    key,
    element,
    map,
    ranges,
    componentsOnly: claim === "workspace",
  });
  return target?.kind === "frame" || sameSelection(target, selected)
    ? undefined
    : target;
}
