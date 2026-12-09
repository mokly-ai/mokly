/**
 * The relations between the shown rows and the keys of the tree widget. The
 * host lists the rows in page order with their depths, so each row's parent
 * is the nearest earlier row of a smaller depth, and its children follow it.
 */

import type { LayersTreeRow } from "./layers-records.js";

/** The relations of the shown rows, by index. */
export interface LayersRelations {
  /** The index of each row's parent row, or -1 for a top row. */
  parent: readonly number[];
  /** Each row's place among its siblings, from 1. */
  position: readonly number[];
  /** The number of each row's siblings, the row included. */
  size: readonly number[];
  /** The index of each row id. */
  index: ReadonlyMap<string, number>;
}

/**
 * The relations of the rows in one pass. A depth that skips a level, which
 * a valid tree never gives, still makes the nearest shallower row the
 * parent.
 */
export function layersRelations(
  rows: readonly LayersTreeRow[],
): LayersRelations {
  const parent: number[] = [];
  const position: number[] = [];
  const index = new Map<string, number>();
  // The open ancestors of the current row, deepest last.
  const ancestors: number[] = [];
  const counts = new Map<number, number>();
  rows.forEach((row, at) => {
    while (ancestors.length > 0 && rows[ancestors.at(-1)!]!.depth >= row.depth)
      ancestors.pop();
    const above = ancestors.at(-1) ?? -1;
    const place = (counts.get(above) ?? 0) + 1;
    counts.set(above, place);
    parent.push(above);
    position.push(place);
    index.set(row.id, at);
    ancestors.push(at);
  });
  const size = parent.map((above) => counts.get(above) ?? 1);
  return { parent, position, size, index };
}

/** What a key of the tree widget does. */
export type LayersKeyAction =
  /** Move the tree's focus to the row at the index. */
  | { kind: "focus"; index: number }
  /** Open or close the row at the index. */
  | { kind: "disclose"; index: number; open: boolean }
  /** Do what a press on the row at the index does. */
  | { kind: "press"; index: number };

/**
 * The action of a key on the focused row, or none for a key that the tree
 * leaves to the page. Up and Down move between the rows, and Home and End
 * move to the first and the last row. Right opens a closed row and moves
 * into an open one; Left closes an open row and moves from any other row
 * to its parent. Enter presses the row.
 */
export function layersKeyAction(
  key: string,
  rows: readonly LayersTreeRow[],
  relations: LayersRelations,
  at: number,
): LayersKeyAction | undefined {
  const row = rows[at];
  if (row === undefined) return undefined;
  const focus = (index: number) =>
    rows[index] === undefined ? undefined : { kind: "focus" as const, index };
  switch (key) {
    case "ArrowDown":
      return focus(at + 1);
    case "ArrowUp":
      return focus(at - 1);
    case "Home":
      return focus(0);
    case "End":
      return focus(rows.length - 1);
    case "ArrowRight":
      if (row.disclosure === "closed")
        return { kind: "disclose", index: at, open: true };
      return row.disclosure === "open" && relations.parent[at + 1] === at
        ? focus(at + 1)
        : undefined;
    case "ArrowLeft":
      if (row.disclosure === "open")
        return { kind: "disclose", index: at, open: false };
      return focus(relations.parent[at] ?? -1);
    case "Enter":
      return { kind: "press", index: at };
    default:
      return undefined;
  }
}
