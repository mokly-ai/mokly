/**
 * The links of a Layers tree, in typed arrays so that each row stays cheap
 * on a page of up to 1,000,000 layers. Row `n` below `elements` is the layer
 * at position `n` of the frame's list, and row `elements + r` is the row of
 * range `r` of the usage.
 * A tree without element details has no element rows, so row `r` is the row
 * of range `r`. A range without a row, such as the root range, has no links.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { holderTable } from "./holding_component.js";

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

/**
 * Links that rows join in page order, so each row's children keep it. Each
 * row's parent joined before it, so the links always form a finite tree.
 */
export class LinksBuilder {
  readonly parent: Int32Array;
  readonly firstChild: Int32Array;
  readonly nextSibling: Int32Array;
  /** The rows in the order that they joined. */
  readonly order: Int32Array;
  joinedRows = 0;
  private readonly lastChild: Int32Array;
  private readonly joined: Uint8Array;
  firstTop = NO_ROW;
  private lastTop = NO_ROW;

  constructor(size: number) {
    this.parent = new Int32Array(size).fill(NO_ROW);
    this.firstChild = new Int32Array(size).fill(NO_ROW);
    this.nextSibling = new Int32Array(size).fill(NO_ROW);
    this.order = new Int32Array(size);
    this.lastChild = new Int32Array(size).fill(NO_ROW);
    this.joined = new Uint8Array(size);
  }

  private hasJoined(row: number): boolean {
    return row === NO_ROW || this.joined[row] === 1;
  }

  /**
   * Add `row` after the other children of `parent`. A parent that has not
   * joined yet gives way to `fallback`, else to the top.
   */
  append(want: number, row: number, fallback = NO_ROW): void {
    const parent = this.hasJoined(want)
      ? want
      : this.hasJoined(fallback)
        ? fallback
        : NO_ROW;
    this.parent[row] = parent;
    const last = parent === NO_ROW ? this.lastTop : this.lastChild[parent]!;
    if (last !== NO_ROW) this.nextSibling[last] = row;
    else if (parent === NO_ROW) this.firstTop = row;
    else this.firstChild[parent] = row;
    if (parent === NO_ROW) this.lastTop = row;
    else this.lastChild[parent] = row;
    this.joined[row] = 1;
    this.order[this.joinedRows++] = row;
  }

  links(elements: number, defaultOpen: Uint8Array | undefined): LayersLinks {
    const { firstChild, firstTop, nextSibling, parent } = this;
    return { elements, firstTop, parent, firstChild, nextSibling, defaultOpen };
  }
}

/**
 * The tree of a frame without element details: a component row for each
 * instance range, under the row of its holding component, in range order.
 */
export function componentLinks(
  ranges: readonly ComponentRangeRecord[],
): LayersLinks {
  const holders = holderTable(ranges);
  const links = new LinksBuilder(ranges.length);
  // The table gives -1, which is `NO_ROW`, to a range that nothing holds.
  for (let index = 0; index < ranges.length; index++)
    if (ranges[index]?.target.kind === "instance")
      links.append(holders[index] ?? NO_ROW, index);
  return links.links(0, undefined);
}
