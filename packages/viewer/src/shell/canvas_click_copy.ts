/**
 * The copy that a canvas click gives an instance with copies: the copy of
 * the key that holds the clicked element, by the element's owner region and
 * the range parents. Else the first copy of the key that lies directly in
 * that element, whose nearest enclosing element it is. Else the first copy.
 * A click without an element, or on a frame without a checked map, gives the
 * first copy. The hover outline shows the copy that a click at that point
 * would give.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { copyParent, regionElements } from "./copy_elements.js";
import { readyFrameRanges } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { holdingRanges, rangeIndex } from "./holding_component.js";
import { copiesOf } from "./instance_copies.js";

/** The copy that a canvas click gives an instance. */
export function clickCopy({
  element,
  key,
  map,
  ranges,
}: {
  /** The clicked element: the click event's `element`. */
  element: number | undefined;
  key: string;
  /** The frame's checked map, while it has element details. */
  map: ElementMapV1 | undefined;
  ranges: readonly ComponentRangeRecord[];
}): string | undefined {
  const copies = copiesOf(ranges, key);
  // A key with one copy gives that copy, so a hover reads no map for it.
  if (copies.length < 2) return copies[0];
  const region = element === undefined ? undefined : map?.rows[element]?.[3];
  if (!map || element === undefined || region === undefined) return copies[0];
  for (const holder of holdingRanges(ranges, region ?? undefined))
    if (holder.key === key) return holder.id;
  const elements = regionElements(map, ranges);
  const direct = copies.find((copy) => {
    const index = rangeIndex(copy);
    return index !== undefined && copyParent(map, elements, index) === element;
  });
  return direct ?? copies[0];
}

/** The copy that a click on a frame's session gives, with its checked map. */
export function clickedCopy(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession,
  key: string,
  element: number | undefined,
): string | undefined {
  const state = registry?.elements.getState(session);
  return clickCopy({
    element,
    key,
    map: state?.kind === "ready" ? state.map : undefined,
    ranges: readyFrameRanges(session),
  });
}
