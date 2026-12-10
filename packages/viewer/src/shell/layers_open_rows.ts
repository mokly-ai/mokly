/**
 * The rows of one canvas frame's Layers tree that the reader or a selection
 * opened or closed, apart from the default depth. The state names each row
 * by its id, so a row keeps its state when the element rows join or leave
 * the tree and across a new document of the same frame. An id that names no
 * row of the current tree is ignored. Another frame starts at the default
 * depth.
 */

export interface LayersOpenRows {
  /** The key of the canvas frame whose tree the rows belong to. */
  frame: string | undefined;
  open: ReadonlySet<string>;
  closed: ReadonlySet<string>;
  /** The row ids of the path that a selection opened last. */
  path: readonly string[];
}

export const DEFAULT_OPEN_ROWS: LayersOpenRows = {
  frame: undefined,
  open: new Set(),
  closed: new Set(),
  path: [],
};

/** Whether a row stands open, from its state or its default depth. */
export function isRowOpen(
  state: LayersOpenRows,
  id: string,
  openByDefault: boolean,
): boolean {
  return state.open.has(id) || (openByDefault && !state.closed.has(id));
}

/** The reader opens or closes a row, which then keeps that choice. */
export function setRowOpen(
  state: LayersOpenRows,
  id: string,
  open: boolean,
): LayersOpenRows {
  const opened = new Set(state.open);
  const closed = new Set(state.closed);
  if (open) {
    opened.add(id);
    closed.delete(id);
  } else {
    opened.delete(id);
    closed.add(id);
  }
  return { ...state, open: opened, closed };
}

/**
 * The rows of the tree's frame after the selection's path: another frame
 * starts at the default depth, and a path that changed opens each of its
 * rows. A path changes when the selection changes, and when the element rows
 * join the tree, so the element rows on the path open then. A cleared
 * selection leaves every row as it stands.
 */
export function followSelection(
  state: LayersOpenRows,
  frame: string,
  path: readonly string[],
): LayersOpenRows {
  const current =
    state.frame === frame ? state : { ...DEFAULT_OPEN_ROWS, frame };
  if (
    current.path.length === path.length &&
    current.path.every((id, index) => id === path[index])
  )
    return current;
  const open = new Set(current.open);
  const closed = new Set(current.closed);
  for (const id of path) {
    open.add(id);
    closed.delete(id);
  }
  return { frame, open, closed, path };
}
