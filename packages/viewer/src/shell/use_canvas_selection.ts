/**
 * The canvas selection of a screen's or a component's workspace. In
 * Inspect and in the host's tab, which follows Inspect's rules and stays
 * shown, a click on a frame selects under the element clicks of
 * `use_canvas_clicks.ts`, unless the click follows a link, and a host pick
 * takes the click in every tab. A click on the empty canvas and Escape follow
 * the rules of each tab in `canvas_modes.ts`: they act only on the selection
 * that the canvas draws. A click on the empty canvas clears that selection,
 * and Escape steps it up one level, which clears a selected frame. The
 * canvas's Escape asks the selection through `escape`, which tells whether
 * the Escape stepped the selection up, so the canvas keeps its active frame.
 * Each new instance selection keeps a chosen copy of its key: the copy that a
 * click, a label, or Escape gives, else the first copy, and a route's copy
 * follows the frame's next boundary list. A route's instance and a variant
 * set's routed saved variant select on arrival. Each frame's session tells
 * the selection when the frame's document is replaced or the instance leaves
 * its ready usage. The workspace holds the state, so the compact layout can
 * show a variant set's selected frame alone.
 */

import { useEffect, useMemo, useRef, type Dispatch } from "react";

import { escapeAction } from "./canvas_escape_step.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import { canvasClears, type CanvasMode } from "./canvas_modes.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasSelected,
  type CanvasSelectionAction,
  type CanvasSelectionState,
} from "./canvas_selection.js";
import {
  frameStatesSignature,
  routeSelection,
} from "./canvas_selection_frames.js";
import { useOwnedReducer } from "./entry_owner.js";
import { readyFrameRanges } from "./frame_instances.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import { chosenCopy } from "./instance_copies.js";
import { useShellStore } from "./store_context.js";
import { useCanvasClicks } from "./use_canvas_clicks.js";
import { useSelectionFrames } from "./use_selection_frames.js";
import { useShownCopy } from "./use_shown_copy.js";

/** The canvas selection, and how a reader changes it. */
export interface WorkspaceCanvasSelection {
  state: CanvasSelectionState;
  /** The mounted session of each frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
  clear(): void;
  /**
   * Step the selection up under the canvas's Escape rule, for an Escape of
   * the canvas. Returns whether the Escape stepped the selection up, which
   * keeps the canvas's active frame; a clear, and an Escape that acts on no
   * drawn selection, return false.
   */
  escape(): boolean;
  /**
   * Tell whether the reader's prop edits replace the frames' documents, which
   * keeps a selected instance through each replacement.
   */
  followEdits(editing: boolean): void;
  /** Ask Inspect to scroll to its Selection section again. */
  reveal(): void;
  /** The selection that the shown route names, which its installation makes. */
  routeNamed(): CanvasSelected | undefined;
  /**
   * Select an element on a frame, such as from its Layers row; `reveal`
   * scrolls Inspect to Selection.
   */
  selectElement(frame: string, element: number, reveal: boolean): void;
  /** Select a frame. */
  selectFrame(frame: string): void;
  /**
   * Select a frame of the entry at `path` once the next route installs that
   * entry. A route names no frame of a component's own example, so a choice
   * that opens the entry's page keeps its frame here. The installation of any
   * other route drops it.
   */
  selectFrameOnRoute(path: string, frame: string): void;
  /**
   * Select an instance on a frame, with `copy` as its chosen copy, else the
   * first copy of its key; `reveal` scrolls Inspect to Selection.
   */
  selectInstance(
    frame: string,
    key: string,
    reveal: boolean,
    copy?: string,
  ): void;
}

/**
 * The selection that the workspace gives its canvas and Inspect. A frame is
 * chosen through the workspace's one frame choice, which also picks it in the
 * compact layout, so the selection of a frame is not here.
 */
export type WorkspacePicks = Omit<
  WorkspaceCanvasSelection,
  "selectFrame" | "selectFrameOnRoute"
>;

/**
 * The state of the canvas selection, which the workspace holds for the
 * entry of `owner`. `routed` is what the route selects from the first
 * render, such as a variant set's routed saved variant's frame. Another
 * owner starts again from `routed`, in the render of the switch.
 */
export function useCanvasSelectionState(
  owner: string,
  routed: CanvasSelected | undefined,
): [CanvasSelectionState, Dispatch<CanvasSelectionAction>] {
  return useOwnedReducer(owner, canvasSelectionReducer, () =>
    routed ? { ...NO_SELECTION, selected: routed } : NO_SELECTION,
  );
}

export function useCanvasSelection({
  dispatch,
  mode,
  plans,
  routed,
  set,
  state,
}: {
  dispatch: Dispatch<CanvasSelectionAction>;
  /** Every frame of the canvas, the hidden ones included. */
  plans: readonly CanvasFramePlan[];
  /**
   * The routed entry, whether it is a saved variant of a set, the scheme of
   * the frame that a routed variant selects, and whether the compact layout
   * shows one frame.
   */
  routed: {
    compact: boolean;
    path: string;
    /** The preview scheme of the selection. */
    preview: "dark" | "light";
    savedVariant: boolean;
    scheme: "dark" | "light";
  };
  /** The tab whose rules the canvas follows, asked when a click or Escape arrives. */
  mode: () => CanvasMode;
  /** Whether the canvas holds a variant set. */
  set: boolean;
  state: CanvasSelectionState;
}): WorkspaceCanvasSelection {
  const store = useShellStore();
  const registry = useOptionalShellFrameRegistry();
  const { frames, sessions } = useSelectionFrames(
    registry,
    plans,
    state.selected,
  );
  // A route's instance can wait for a frame that is ready already.
  const signature = frameStatesSignature(frames);
  useEffect(() => {
    dispatch({ type: "reconcile", frames, set });
  }, [signature, set, state.pending]);

  // Each route installation names its own selection.
  const { route, routeInstallation: installation, selection } = store.state;
  const selectionRoute =
    route.instance &&
    route.viewport === undefined &&
    selection.viewport !== "both"
      ? { ...route, viewport: selection.viewport }
      : route;
  const latestPlans = useRef(plans);
  latestPlans.current = plans;
  const latestRoute = useRef({ route: selectionRoute, routed });
  latestRoute.current = { route: selectionRoute, routed };
  const kept = useRef<{ frame: string; path: string }>(undefined);
  useEffect(() => {
    const chosen = kept.current;
    kept.current = undefined;
    const named =
      routeSelection(selectionRoute, latestPlans.current, routed) ??
      (chosen?.path === routed.path ? { frame: chosen.frame } : undefined);
    dispatch(
      named === undefined
        ? { type: "route" }
        : "instance" in named
          ? { type: "route", instance: named.instance }
          : { type: "route", frame: named.frame },
    );
  }, [installation, routed.path]);
  // A route's instance that only a hidden frame holds shows that frame's
  // viewport: Both on the wide canvas, and the frame's viewport in the
  // compact layout, which then picks it. The preview scheme stays.
  const found = state.pending?.found ? state.pending.frame : undefined;
  useEffect(() => {
    const plan = latestPlans.current.find((frame) => frame.key === found);
    if (!plan || plan.kind === "component") return;
    store.select({ viewport: routed.compact ? plan.viewport : "both" });
  }, [found]);
  // A route's instance and a host's scroll take the copy that shows.
  useShownCopy(registry, sessions, state, dispatch);

  // A click and Escape read the selection as it is when they arrive.
  const latest = useRef({ mode, sessions, state });
  latest.current = { mode, sessions, state };
  useCanvasClicks(registry, latest, dispatch);

  return useMemo(
    (): WorkspaceCanvasSelection => ({
      state,
      sessions,
      clear: () => dispatch({ type: "clear" }),
      escape: () => {
        const { mode, sessions, state } = latest.current;
        const selected = state.selected;
        if (!selected || !canvasClears(mode(), selected)) return false;
        const session = sessions.get(selected.frame);
        const elements = session && registry?.elements.getState(session);
        const action = escapeAction(state, session, elements);
        dispatch(action);
        return action.type === "select";
      },
      followEdits: (editing) => dispatch({ type: "editing", editing }),
      reveal: () => dispatch({ type: "reveal" }),
      routeNamed: () => {
        const { route, routed: shown } = latestRoute.current;
        const named = routeSelection(route, latestPlans.current, shown);
        if (named === undefined) return undefined;
        // A route's copy follows the frame's next boundary list, so the
        // route names none.
        return "instance" in named
          ? { kind: "instance" as const, ...named.instance, copy: undefined }
          : { kind: "frame" as const, frame: named.frame };
      },
      selectElement: (frame, element, reveal) =>
        dispatch({
          type: "select",
          generation: sessions.get(frame)?.generation,
          selected: { kind: "element", frame, element },
          reveal,
        }),
      selectFrame: (frame: string) =>
        dispatch({
          type: "select",
          generation: sessions.get(frame)?.generation,
          selected: { kind: "frame", frame },
          reveal: true,
        }),
      selectFrameOnRoute: (path, frame) => {
        kept.current = { frame, path };
      },
      selectInstance: (frame, key, reveal, copy) =>
        dispatch({
          type: "select",
          generation: sessions.get(frame)?.generation,
          selected: {
            kind: "instance",
            frame,
            key,
            copy: chosenCopy(readyFrameRanges(sessions.get(frame)), key, copy),
          },
          reveal,
        }),
    }),
    [dispatch, registry, sessions, state],
  );
}
