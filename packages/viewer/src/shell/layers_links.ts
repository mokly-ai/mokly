/**
 * The links of a Layers tree, in typed arrays so that each row stays cheap
 * on a map of up to 1,000,000 rows. Row `n` below `elements` is element `n`
 * of the map, and row `elements + r` is the row of range `r` of the usage.
 * A tree without element details has no element rows, so row `r` is the row
 * of range `r`. A range without a row, such as the root range, has no links.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { parentRange } from "./holding_component.js";

export const NO_ROW = -1;

export interface LayersLinks {
  /** The number of element rows, which come before the range rows. */
  elements: number;
  /** The first row at the top of the tree. */
  firstTop: number;
  /** Each row's parent row, or `NO_ROW` at the top. */
  parent: Int32Array;
  firstChild: Int32Array;
  nextSibling: Int32Array;
  /**
   * Which rows stand open at the default depth: each element row and each
   * slot row that holds a component row below it. None without elements.
   */
  defaultOpen: Uint8Array | undefined;
}

/** Links that rows join in page order, so each row's children keep it. */
export class LinksBuilder {
  readonly parent: Int32Array;
  readonly firstChild: Int32Array;
  readonly nextSibling: Int32Array;
  private readonly lastChild: Int32Array;
  firstTop = NO_ROW;
  private lastTop = NO_ROW;

  constructor(size: number) {
    this.parent = new Int32Array(size).fill(NO_ROW);
    this.firstChild = new Int32Array(size).fill(NO_ROW);
    this.nextSibling = new Int32Array(size).fill(NO_ROW);
    this.lastChild = new Int32Array(size).fill(NO_ROW);
  }

  /** Add `row` after the other children of `parent`, or at the top. */
  append(parent: number, row: number): void {
    this.parent[row] = parent;
    const last = parent === NO_ROW ? this.lastTop : this.lastChild[parent]!;
    if (last !== NO_ROW) this.nextSibling[last] = row;
    else if (parent === NO_ROW) this.firstTop = row;
    else this.firstChild[parent] = row;
    if (parent === NO_ROW) this.lastTop = row;
    else this.lastChild[parent] = row;
  }

  links(elements: number, defaultOpen: Uint8Array | undefined): LayersLinks {
    const { firstChild, firstTop, nextSibling, parent } = this;
    return { elements, firstTop, parent, firstChild, nextSibling, defaultOpen };
  }
}

/**
 * The instance range that holds each range, or `NO_ROW`: the innermost
 * instance range around it, through slot ranges, up to the root range.
 */
export function rangeHolders(
  ranges: readonly ComponentRangeRecord[],
): Int32Array {
  const holders = new Int32Array(ranges.length).fill(NO_ROW);
  for (let index = 0; index < ranges.length; index++) {
    const parent = parentRange(ranges, index);
    const target = parent === undefined ? undefined : ranges[parent]?.target;
    if (parent === undefined || target?.kind === "root") continue;
    holders[index] =
      target?.kind === "instance" ? parent : (holders[parent] ?? NO_ROW);
  }
  return holders;
}

/**
 * The tree of a frame without element details: a component row for each
 * instance range, under the row of its holding component, in range order.
 */
export function componentLinks(
  ranges: readonly ComponentRangeRecord[],
): LayersLinks {
  const holders = rangeHolders(ranges);
  const links = new LinksBuilder(ranges.length);
  for (let index = 0; index < ranges.length; index++)
    if (ranges[index]?.target.kind === "instance")
      links.append(holders[index]!, index);
  return links.links(0, undefined);
}
