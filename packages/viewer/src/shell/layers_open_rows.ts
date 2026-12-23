/**
 * The rows of the Layers tree that the reader or a selection opened or
 * closed, apart from the default depth. The state names each frame by its
 * key and each row of a frame by its id, so a row keeps its state when the
 * element rows join or leave the tree, across a new document of the same
 * frame, and while its frame's row is closed. An id that names no row of the
 * current tree is ignored. By default only the current frame stands open:
 * the frame that holds the selection, else the first frame.
 */

/** The open rows of one frame's tree. */
export interface LayersOpenRows {
  open: ReadonlySet<string>;
  closed: ReadonlySet<string>;
  /** The row ids of the path that a selection opened last. */
  path: readonly string[];
}

export const DEFAULT_OPEN_ROWS: LayersOpenRows = {
  open: new Set(),
  closed: new Set(),
  path: [],
};

/** Whether a row stands open, from its state or its default depth. */
export function isRowOpen(
  state: Pick<LayersOpenRows, "closed" | "open">,
  id: string,
  openByDefault: boolean,
): boolean {
  return state.open.has(id) || (openByDefault && !state.closed.has(id));
}

/** The state after `ids` open, or close, which they then keep. */
function rowsOpened<State extends Pick<LayersOpenRows, "closed" | "open">>(
  state: State,
  ids: readonly string[],
  open: boolean,
): State {
  const opened = new Set(state.open);
  const closed = new Set(state.closed);
  for (const id of ids) {
    (open ? opened : closed).add(id);
    (open ? closed : opened).delete(id);
  }
  return { ...state, open: opened, closed };
}

/** The reader opens or closes a row, which then keeps that choice. */
export function setRowOpen(
  state: LayersOpenRows,
  id: string,
  open: boolean,
): LayersOpenRows {
  return rowsOpened(state, [id], open);
}

function samePath(left: readonly string[], right: readonly string[]) {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

/**
 * A frame's rows after the selection's path: a path that changed opens each
 * of its rows. A path changes when the selection changes, and when the
 * element rows join the tree, so the element rows on the path open then. A
 * cleared selection leaves every row as it stands.
 */
export function followSelection(
  state: LayersOpenRows,
  path: readonly string[],
): LayersOpenRows {
  if (samePath(state.path, path)) return state;
  return { ...rowsOpened(state, path, true), path };
}

/** The open rows of the tree: its frames, and each frame's own rows. */
export interface LayersOpenFrames {
  /** The keys of the frames that the reader opened or closed. */
  frames: Pick<LayersOpenRows, "closed" | "open">;
  /** The rows of each frame that the reader or a selection changed. */
  rows: ReadonlyMap<string, LayersOpenRows>;
  /** The key of the frame that held the selection last. */
  selected: string | undefined;
  /** Whether that selection was the frame itself. */
  whole: boolean;
}

export const DEFAULT_OPEN_FRAMES: LayersOpenFrames = {
  frames: { open: new Set(), closed: new Set() },
  rows: new Map(),
  selected: undefined,
  whole: false,
};

/** The open rows of one frame, or its default depth. */
export function frameOpenRows(
  state: LayersOpenFrames,
  frame: string,
): LayersOpenRows {
  return state.rows.get(frame) ?? DEFAULT_OPEN_ROWS;
}

/** The reader opens or closes a row of a frame. */
export function setFrameRowOpen(
  state: LayersOpenFrames,
  frame: string,
  id: string,
  open: boolean,
): LayersOpenFrames {
  const next = setRowOpen(frameOpenRows(state, frame), id, open);
  return { ...state, rows: new Map(state.rows).set(frame, next) };
}

/** The reader opens or closes frames, which then keep that choice. */
export function setFramesOpen(
  state: LayersOpenFrames,
  frames: readonly string[],
  open: boolean,
): LayersOpenFrames {
  return { ...state, frames: rowsOpened(state.frames, frames, open) };
}

/** What the tree reads of the selection: its frame, and its path there. */
export interface SelectionPath {
  frame: string;
  /** The path of an instance or an element, or none for the frame itself. */
  path: readonly string[];
  /** Whether the frame itself is selected. */
  whole: boolean;
}

/**
 * The tree after a selection: a selection that changed opens its frame, also
 * where the reader closed the frame, and each row on its path. The frames
 * and the rows that it leaves stay as the reader left them.
 */
export function followFrameSelection(
  state: LayersOpenFrames,
  selection: SelectionPath | undefined,
): LayersOpenFrames {
  const { frame, path = [], whole = false } = selection ?? {};
  const rows = new Map(state.rows);
  // A later return to a selection of the frame it left opens its path again.
  if (state.selected !== undefined && state.selected !== frame)
    rows.set(
      state.selected,
      followSelection(frameOpenRows(state, state.selected), []),
    );
  if (frame === undefined)
    return state.selected === undefined
      ? state
      : { ...state, rows, selected: undefined, whole: false };
  const last = frameOpenRows(state, frame);
  const next = followSelection(last, path);
  if (state.selected === frame && state.whole === whole && next === last)
    return state;
  rows.set(frame, next);
  const closed = new Set(state.frames.closed);
  closed.delete(frame);
  return {
    frames: { ...state.frames, closed },
    rows,
    selected: frame,
    whole,
  };
}
