/**
 * The holding component of an element, or of a copy of an instance: the
 * innermost component instance whose region holds it on the page. The
 * frame's layers give each element's owner region, whose index `n` names the
 * range `r-n` of the frame's usage, and each range names the region around
 * it. A slot
 * range passes the walk on to the region around it, so slot content belongs
 * to the component that receives it, not to the region that wrote it. The
 * root range of a component's own page is a boundary, not an instance, so
 * the walk ends there. One table of holders, which one pass in range order
 * fills, gives every walk.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import type { FrameLayers } from "./frame_layers.js";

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

/** The holder of a range that no instance range holds. */
const NO_HOLDER = -1;

/**
 * The instance range that holds each range, or `NO_HOLDER`: the innermost
 * instance range around it, through slot ranges, up to the root range. Each
 * range's parent comes before it, so one pass fills the table.
 */
export function holderTable(
  ranges: readonly ComponentRangeRecord[],
): Int32Array {
  const holders = new Int32Array(ranges.length).fill(NO_HOLDER);
  for (let index = 0; index < ranges.length; index++) {
    const parent = parentRange(ranges, index);
    if (parent === undefined || ranges[index]?.target.kind === "root") continue;
    const kind = ranges[parent]?.target.kind;
    if (kind === "instance") holders[index] = parent;
    else if (kind === "slot") holders[index] = holders[parent] ?? NO_HOLDER;
  }
  return holders;
}

function holding(
  ranges: readonly ComponentRangeRecord[],
  index: number,
): HoldingRange | undefined {
  const range = ranges[index];
  return range?.target.kind === "instance"
    ? { id: range.id, index, key: range.target.instanceKey }
    : undefined;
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
  if (start === undefined) return;
  const holders = holderTable(ranges);
  let index = holding(ranges, start) ? start : (holders[start] ?? NO_HOLDER);
  for (; index !== NO_HOLDER; index = holders[index] ?? NO_HOLDER) {
    const holder = holding(ranges, index);
    if (holder) yield holder;
  }
}

/**
 * The holding component of the element with a session id, if the layers hold
 * the element and a component holds it.
 */
export function elementHolder(
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
  element: number,
): HoldingRange | undefined {
  const position = layers.positions.get(element);
  // An element outside every region has a negative owner.
  const owner = position === undefined ? undefined : layers.owners[position];
  return holdingRanges(
    ranges,
    owner === undefined || owner < 0 ? undefined : owner,
  ).next().value;
}

/** The holding component of the copy at range `index`, if one holds it. */
export function copyHolder(
  ranges: readonly ComponentRangeRecord[],
  index: number,
): HoldingRange | undefined {
  return holding(ranges, holderTable(ranges)[index] ?? NO_HOLDER);
}
