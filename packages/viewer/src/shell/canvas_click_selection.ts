/**
 * What a canvas click selects, under the
 * [element clicks](../../../../docs/protocol/mokly-viewer-element-selection.md#clicks),
 * from the shown tab, the inspection's claim, and the frame's listed
 * evidence: the one rule of the clicks and of the hover outline. A click
 * selects only in Inspect, and a host pick takes every click. The innermost
 * component under the pointer decides the click. The selected component is a
 * place: the chosen copy of a selected instance, or the copy that holds a
 * selected element. A click on that place selects the element under the
 * pointer only when that component holds it; otherwise the selection stays.
 * A click on another copy of the same instance selects that copy first, where
 * the click names its copy; a click that names no copy counts by its key
 * alone, so its fallback to the first copy never moves the selection.
 * Another component takes the click, with the copy of `clickCopy`. A click
 * outside every component selects its element at once, once the frame has
 * listed layers. While Highlight components is on, a click selects components
 * only, and a host's instance highlight keeps the clicks of Inspect.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { clickCopy } from "./canvas_click_copy.js";
import { clickSelects, type CanvasMode } from "./canvas_modes.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { ShellInspectionKind } from "./frame_inspection_types.js";
import { ownerRegion, type FrameLayers } from "./frame_layers.js";
import { elementHolder, holdingRanges } from "./holding_component.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

/** What a click selects: an instance with its copy, or an element. */
export type CanvasClickTarget = Extract<
  CanvasSelected,
  { kind: "instance" | "element" }
>;

/** A place of a component on the page: an instance, and one of its copies. */
export interface ComponentPlace {
  key: string;
  /** The range id `r-n` of the copy. */
  copy: string | undefined;
}

/** Whether two places are the same copy of the same instance. */
export function samePlace(
  left: ComponentPlace,
  right: ComponentPlace,
): boolean {
  return left.key === right.key && left.copy === right.copy;
}

/**
 * The place of the selected component on `frame`, as Escape and the holder's
 * chip give it: the chosen copy of a selected instance, or the copy that
 * holds a selected element. None on another frame, for a selected frame, and
 * for an element that no component holds or that no listed layers hold.
 */
function selectedPlace(
  frame: string,
  selected: CanvasSelected | undefined,
  layers: FrameLayers | undefined,
  ranges: readonly ComponentRangeRecord[],
): ComponentPlace | undefined {
  if (selected?.frame !== frame) return undefined;
  if (selected.kind === "instance")
    return {
      key: selected.key,
      copy: keptCopy(copiesOf(ranges, selected.key), selected.copy),
    };
  if (selected.kind !== "element" || !layers) return undefined;
  const holder = elementHolder(layers, ranges, selected.element);
  return holder && { key: holder.key, copy: holder.id };
}

/**
 * What clicks select under the claim of the inspection that owns the frames:
 * nothing during a host pick, which takes the click, components only under
 * Highlight components, and anything under a host's instance highlight or
 * without a claim. A new claim kind needs its rule here.
 */
function claimClicks(
  claim: ShellInspectionKind | undefined,
): "none" | "components" | "any" {
  switch (claim) {
    case "pick":
      return "none";
    case "workspace":
      return "components";
    case "highlight":
    case undefined:
      return "any";
  }
}

interface CanvasClick {
  frame: string;
  selected: CanvasSelected | undefined;
  /** The click event's `key`: the innermost component under the pointer. */
  key: string | null;
  /** The click event's `element`, a session id. */
  element: number | undefined;
  /** The frame's listed layers, from `listedElements`. */
  layers: FrameLayers | undefined;
  ranges: readonly ComponentRangeRecord[];
  /** The canvas mode of the shown tab. */
  mode: CanvasMode;
  /** The kind of the inspection that owns the frames, if one does. */
  claim: ShellInspectionKind | undefined;
}

/**
 * Decide what a canvas click selects with the frame's listed evidence, or
 * none when the selection stays.
 */
export function canvasClickSelection({
  claim,
  element,
  frame,
  key,
  layers,
  mode,
  ranges,
  selected,
}: CanvasClick): CanvasClickTarget | undefined {
  const clicks = clickSelects(mode) ? claimClicks(claim) : "none";
  if (clicks === "none") return undefined;
  const componentsOnly = clicks === "components";
  if (key !== null) {
    // Under Highlight components each click selects its component.
    const place = componentsOnly
      ? undefined
      : selectedPlace(frame, selected, layers, ranges);
    const { copy, named } = clickCopy({ element, key, layers, ranges });
    const onPlace =
      place !== undefined &&
      (named ? samePlace(place, { key, copy }) : place.key === key);
    if (!onPlace) return { kind: "instance", frame, key, copy };
  }
  if (
    componentsOnly ||
    element === undefined ||
    !layers?.positions.has(element)
  )
    return undefined;
  if (key === null) return { kind: "element", frame, element };
  for (const holder of holdingRanges(ranges, ownerRegion(layers, element)))
    if (holder.key === key) return { kind: "element", frame, element };
  return undefined;
}
