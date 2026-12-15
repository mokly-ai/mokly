/**
 * The copy that a canvas click gives an instance with copies, and whether the
 * click names that copy. The click names the copy of the key that holds the
 * clicked element, by the element's owner region and the range parents, else
 * the one copy of the key that lies directly in that element, whose nearest
 * enclosing element it is. Otherwise the copy is a fallback: the first of
 * several copies that lie directly in the clicked element, else the first
 * copy, as for a click without an element or on a frame without listed
 * layers. A key with one copy gives that copy. `canvasClickSelection` gives this
 * copy to the instance that a click selects, and only a copy that the click
 * names moves the selection to another copy of its instance, so the hover
 * outline shows the copy that a click at that point would give.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { copyParent, regionElements } from "./copy_elements.js";
import { ownerRegion, type FrameLayers } from "./frame_layers.js";
import { holdingRanges, rangeIndex } from "./holding_component.js";
import { copiesOf } from "./instance_copies.js";

/** The copy that a canvas click gives an instance. */
export interface ClickCopy {
  /** The range id `r-n` of the copy, or none for a key without copies. */
  copy: string | undefined;
  /**
   * Whether the click names the copy: the copy holds the clicked element, it
   * is the one copy that lies directly in that element, or the key has one
   * copy. Otherwise the copy is a fallback.
   */
  named: boolean;
}

/** The copy that a canvas click gives an instance. */
export function clickCopy({
  element,
  key,
  layers,
  ranges,
}: {
  /** The clicked element: the click event's `element`, a session id. */
  element: number | undefined;
  key: string;
  /** The frame's listed layers, while it has element details. */
  layers: FrameLayers | undefined;
  ranges: readonly ComponentRangeRecord[];
}): ClickCopy {
  const copies = copiesOf(ranges, key);
  // A key with one copy gives that copy, so a hover reads no layers for it.
  if (copies.length < 2) return { copy: copies[0], named: copies.length === 1 };
  const position =
    element === undefined ? undefined : layers?.positions.get(element);
  if (!layers || element === undefined || position === undefined)
    return { copy: copies[0], named: false };
  for (const holder of holdingRanges(ranges, ownerRegion(layers, element)))
    if (holder.key === key) return { copy: holder.id, named: true };
  const elements = regionElements(layers, ranges);
  const direct = copies.filter((copy) => {
    const index = rangeIndex(copy);
    return (
      index !== undefined && copyParent(layers, elements, index) === position
    );
  });
  return direct.length === 1
    ? { copy: direct[0], named: true }
    : { copy: direct[0] ?? copies[0], named: false };
}
