/**
 * The holding component of an element, or of a copy of an instance: the
 * innermost component instance whose region holds it on the page. The map
 * gives each element's owner region, whose index `n` names the range `r-n`
 * of the frame's usage, and each range names the region around it. A slot
 * range passes the walk on to the region around it, so slot content belongs
 * to the component that receives it, not to the region that wrote it. The
 * root range of a component's own page is a boundary, not an instance, so
 * the walk ends there.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

/** One instance range that holds a place on the page. */
export interface HoldingRange {
  /** The range id `r-n`: the copy of the instance that holds the place. */
  id: string;
  index: number;
  key: string;
}

/** The index `n` of a range id `r-n`, or undefined for another id. */
export function rangeIndex(id: string): number | undefined {
  const index = /^r-(0|[1-9][0-9]*)$/.exec(id)?.[1];
  return index === undefined ? undefined : Number(index);
}

/**
 * The range around a range: its parent, which comes earlier in range order
 * in valid usage. A parent that does not come earlier ends the walk, so a
 * walk always ends.
 */
export function parentRange(
  ranges: readonly ComponentRangeRecord[],
  index: number,
): number | undefined {
  const id = ranges[index]?.parentId;
  const parent = id === undefined ? undefined : rangeIndex(id);
  return parent !== undefined && parent < index ? parent : undefined;
}

/**
 * The instance ranges that hold a place on the page, innermost first: the
 * range at `start` when it is an instance range, then each instance range
 * around it, up to the root range or the outermost region.
 */
export function* holdingRanges(
  ranges: readonly ComponentRangeRecord[],
  start: number | undefined,
): Generator<HoldingRange, undefined> {
  for (
    let index = start;
    index !== undefined;
    index = parentRange(ranges, index)
  ) {
    const range = ranges[index];
    if (!range || range.target.kind === "root") return;
    if (range.target.kind === "instance")
      yield { id: range.id, index, key: range.target.instanceKey };
  }
}

/** The holding component of an element of the map, if a component holds it. */
export function elementHolder(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
  element: number,
): HoldingRange | undefined {
  const region = map.rows[element]?.[3];
  return holdingRanges(ranges, region ?? undefined).next().value;
}

/** The holding component of the copy at range `index`, if one holds it. */
export function copyHolder(
  ranges: readonly ComponentRangeRecord[],
  index: number,
): HoldingRange | undefined {
  return holdingRanges(ranges, parentRange(ranges, index)).next().value;
}
