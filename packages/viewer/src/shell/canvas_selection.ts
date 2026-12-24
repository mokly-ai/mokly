/**
 * The canvas selection of one workspace holds a frame, an instance, or an
 * element. A request to show the selection in Inspect is
 * an event that each selection action makes, not a state that a render
 * derives: the panel scrolls to Selection once for each request, so a
 * render in which a frame's usage lacks the instance, such as while a usage
 * revision replaces it, never asks again. A route's instance waits for its
 * frame's ready usage and applies once. A frame's replacement, and an
 * instance that leaves its frame's ready usage, clear an instance. The
 * replacement by a render of the reader's prop edits, or back to the saved
 * view, keeps it, because the edits name the instance by its key. An element
 * also needs ready usage. It stays while element details are checked again
 * on the same document. On a variant set the frame stays selected, so its
 * Props keep their variant. An instance keeps its chosen copy beside its key:
 * a route's instance takes the first copy until the frame's next boundary
 * list gives the copy that shows, under `canvas_shown_copy.ts`, and a ready
 * usage whose ranges of the key no longer hold the chosen copy gives the
 * first copy. A
 * frame that follows the selection's scheme moves only from the frame that
 * it followed, so a route's own choice in the same render wins.
 */

import {
  shownCopyReducer,
  type CanvasListAction,
  type CanvasListRequest,
} from "./canvas_shown_copy.js";
import { keptCopy } from "./instance_copies.js";

/** What the canvas holds selected. */
export type CanvasSelected =
  | { kind: "frame"; frame: string }
  | {
      kind: "instance";
      frame: string;
      key: string;
      /** The range id of the chosen copy, while the frame's usage names it. */
      copy: string | undefined;
    }
  | { kind: "element"; frame: string; element: number };

/** The state of each frame that the selection follows. */
export interface CanvasFrameState {
  /** The generation of the frame's document, while it is mounted. */
  generation: number | undefined;
  /** Whether the frame stands on the canvas. */
  shown: boolean;
  /**
   * The copies of each instance of the frame's ready usage, by the key, or
   * none while it is not ready.
   */
  usage: ReadonlyMap<string, readonly string[]> | undefined;
  /**
   * The element state of the selected element's frame, and whether its
   * listed layers hold the selected element.
   */
  elements?:
    | { kind: "idle" | "pending" | "unavailable" | "unsupported" }
    | { kind: "ready"; holds: boolean }
    | undefined;
}

export interface CanvasSelectionState {
  /** Whether the reader's prop edits replace the frames' documents. */
  editing: boolean;
  /** Whether the held document can be the last one that such edits replace. */
  edited: boolean;
  /** The generation of the document that holds the selected instance or element. */
  generation: number | undefined;
  /**
   * A route's instance that waits for its frame's ready usage, and the other
   * frames to try, in order, when that usage does not hold it.
   */
  pending: RouteInstance | undefined;
  /** Counts the requests to scroll Inspect to its Selection section. */
  reveal: number;
  selected: CanvasSelected | undefined;
  /** The instance whose chosen copy waits for the frame's next boundary list. */
  listRequest: CanvasListRequest | undefined;
}

/** The instance that a route names, on its frame and its fallback frames. */
export interface RouteInstance {
  /** The frame that the instance waits for now. */
  frame: string;
  key: string;
  /** The shown frames to try next, in order. */
  next?: readonly string[];
  /** The hidden frames to try after them, whose viewport the canvas shows. */
  hidden?: readonly string[];
  /** Whether `frame` is one of the hidden frames. */
  fallback?: boolean;
  /** Whether that hidden frame holds the instance and waits to show. */
  found?: boolean;
}

/** The frame after a route instance's current frame, if any is left. */
function nextFrame(pending: RouteInstance): RouteInstance | undefined {
  const [next, ...rest] = pending.next ?? [];
  if (next) return { ...pending, frame: next, next: rest };
  const [hidden, ...others] = pending.hidden ?? [];
  return hidden
    ? { frame: hidden, key: pending.key, hidden: others, fallback: true }
    : undefined;
}

export const NO_SELECTION: CanvasSelectionState = {
  editing: false,
  edited: false,
  generation: undefined,
  pending: undefined,
  reveal: 0,
  selected: undefined,
  listRequest: undefined,
};

export type CanvasSelectionAction =
  | {
      type: "select";
      /** The generation of the selected frame's document, if it is mounted. */
      generation: number | undefined;
      selected: CanvasSelected;
      reveal: boolean;
    }
  | { type: "clear" }
  | { type: "editing"; editing: boolean }
  | {
      type: "follow";
      /** The selected frame that the move starts from. */
      from: string;
      frame: string;
    }
  | { type: "restore"; state: CanvasSelectionState }
  | { type: "reveal" }
  | { type: "route"; instance?: RouteInstance; frame?: string }
  | {
      type: "reconcile";
      frames: ReadonlyMap<string, CanvasFrameState>;
      /** Whether a cleared instance or element leaves its frame selected. */
      set: boolean;
    }
  | CanvasListAction;

function selectedNow(
  state: CanvasSelectionState,
  selected: CanvasSelected | undefined,
): CanvasSelectionState {
  return {
    ...state,
    edited: state.editing,
    generation: undefined,
    pending: undefined,
    selected,
    listRequest: undefined,
  };
}

/** The selection after an instance or element leaves its frame. */
function clearFrameContent(
  state: CanvasSelectionState,
  frame: string,
  set: boolean,
): CanvasSelectionState {
  return selectedNow(state, set ? { kind: "frame", frame } : undefined);
}

function reconciled(
  state: CanvasSelectionState,
  frames: ReadonlyMap<string, CanvasFrameState>,
  set: boolean,
): CanvasSelectionState {
  const pending = state.pending;
  if (pending) {
    const frame = frames.get(pending.frame);
    if (!frame?.usage) return state;
    const copies = frame.usage.get(pending.key);
    // A frame whose ready usage lacks the instance hands it to the next, as
    // a shown frame that the reader hides does.
    if (!copies || (!frame.shown && !pending.fallback))
      return reconciled({ ...state, pending: nextFrame(pending) }, frames, set);
    // A hidden frame that holds the instance waits for the canvas to show it.
    if (!frame.shown)
      return pending.found
        ? state
        : { ...state, pending: { ...pending, found: true } };
    const routed: CanvasSelected = {
      kind: "instance",
      frame: pending.frame,
      key: pending.key,
      copy: copies[0],
    };
    return {
      ...state,
      generation: frame.generation,
      pending: undefined,
      reveal: state.reveal + 1,
      selected: routed,
      // A boundary list after the selection tells which copy shows.
      listRequest: copies.length > 1 ? { selected: routed } : undefined,
    };
  }
  const selected = state.selected;
  if (!selected) return state;
  const frame = frames.get(selected.frame);
  if (!frame?.shown) return selectedNow(state, undefined);
  if (selected.kind === "frame") return state;
  let next = state;
  if (state.generation !== undefined && frame.generation !== state.generation) {
    if (selected.kind !== "instance" || !(state.editing || state.edited))
      return clearFrameContent(state, selected.frame, set);
    // The next document of the frame mounts in a later render.
    if (frame.generation === undefined) return state;
    next = {
      ...state,
      edited: state.editing,
      generation: frame.generation,
    };
  }
  if (selected.kind === "element") {
    const elements = frame.elements;
    if (
      !frame.usage ||
      !elements ||
      elements.kind === "unavailable" ||
      elements.kind === "unsupported" ||
      (elements.kind === "ready" && !elements.holds)
    )
      return clearFrameContent(state, selected.frame, set);
  } else if (frame.usage) {
    const copies = frame.usage.get(selected.key);
    if (!copies) return clearFrameContent(state, selected.frame, set);
    const copy = keptCopy(copies, selected.copy);
    if (copy !== selected.copy)
      next = { ...next, selected: { ...selected, copy } };
  }
  if (next.generation === undefined && frame.generation !== undefined)
    return { ...next, generation: frame.generation };
  return next;
}

export function canvasSelectionReducer(
  state: CanvasSelectionState,
  action: CanvasSelectionAction,
): CanvasSelectionState {
  switch (action.type) {
    case "select":
      return {
        ...selectedNow(state, action.selected),
        generation: action.generation,
        reveal: state.reveal + (action.reveal ? 1 : 0),
      };
    case "clear":
      return state.selected || state.pending
        ? selectedNow(state, undefined)
        : state;
    case "follow":
      return state.selected?.kind === "frame" &&
        state.selected.frame === action.from
        ? selectedNow(state, { kind: "frame", frame: action.frame })
        : state;
    case "restore":
      return { ...action.state, edited: state.edited, editing: state.editing };
    case "editing":
      return action.editing === state.editing
        ? state
        : {
            ...state,
            edited: state.edited || action.editing,
            editing: action.editing,
          };
    case "reveal":
      return { ...state, reveal: state.reveal + 1 };
    case "route":
      if (action.instance)
        return { ...selectedNow(state, undefined), pending: action.instance };
      if (action.frame)
        return {
          ...selectedNow(state, { kind: "frame", frame: action.frame }),
          reveal: state.reveal + 1,
        };
      return state.selected || state.pending
        ? selectedNow(state, undefined)
        : state;
    case "reconcile":
      return reconciled(state, action.frames, action.set);
    case "scrolled":
    case "listed":
      return shownCopyReducer(state, action);
  }
}
