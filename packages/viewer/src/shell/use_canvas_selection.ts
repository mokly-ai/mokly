/**
 * The canvas selection of a screen's or a component's workspace. In
 * Inspect, a click on a frame selects the innermost instance under the
 * pointer, unless the click follows a link, and a host pick takes the click
 * in every tab. Escape clears the selection that the canvas draws, under the
 * rules of each tab in `canvas_modes.ts`. A route's instance and a variant
 * set's routed saved variant select on arrival. Each frame's session tells
 * the selection when the frame's document is replaced or the instance leaves
 * its ready usage. The workspace holds the state, so the compact layout can
 * show a variant set's selected frame alone.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useSyncExternalStore,
  type Dispatch,
} from "react";

import { useCanvasEscape } from "./canvas_escape.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import { canvasClears, clickSelects, type CanvasMode } from "./canvas_modes.js";
import {
  canvasSelectionReducer,
  NO_SELECTION,
  type CanvasSelected,
  type CanvasSelectionAction,
  type CanvasSelectionState,
} from "./canvas_selection.js";
import {
  canvasFrameStates,
  frameSessions,
  frameStatesSignature,
  routeSelection,
  sessionFrame,
} from "./canvas_selection_frames.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameSession,
} from "./frame_registry.js";
import { useShellStore } from "./store_context.js";

/** The canvas selection, and how a reader changes it. */
export interface WorkspaceCanvasSelection {
  state: CanvasSelectionState;
  /** The mounted session of each frame, by the frame's key. */
  sessions: ReadonlyMap<string, ShellFrameSession>;
  clear(): void;
  /** Ask Inspect to scroll to its Selection section again. */
  reveal(): void;
  /** The selection that the shown route names, which its installation makes. */
  routeNamed(): CanvasSelected | undefined;
  /** Select a frame of a variant set. */
  selectFrame(frame: string): void;
  /** Select an instance on a frame; `reveal` scrolls Inspect to Selection. */
  selectInstance(frame: string, key: string, reveal: boolean): void;
}

/**
 * The state of the canvas selection, which the workspace holds. `routed`
 * is what the route selects from the first render, such as a variant set's
 * routed saved variant's frame.
 */
export function useCanvasSelectionState(
  routed: CanvasSelected | undefined,
): [CanvasSelectionState, Dispatch<CanvasSelectionAction>] {
  return useReducer(canvasSelectionReducer, routed, (selected) =>
    selected ? { ...NO_SELECTION, selected } : NO_SELECTION,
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
  const subscribe = useCallback(
    (listener: () => void) => registry?.subscribe(listener) ?? (() => {}),
    [registry],
  );
  const snapshot = useCallback(() => registry?.snapshot() ?? 0, [registry]);
  const revision = useSyncExternalStore(subscribe, snapshot, () => 0);
  const sessions = useMemo(
    () => frameSessions(registry?.values() ?? [], plans),
    [plans, registry, revision],
  );
  const elementFrame =
    state.selected?.kind === "element" ? state.selected.frame : undefined;
  const elementSession =
    elementFrame === undefined ? undefined : sessions.get(elementFrame);
  const subscribeElements = useCallback(
    (listener: () => void) =>
      registry && elementSession
        ? registry.elements.subscribe(listener)
        : () => {},
    [elementSession, registry],
  );
  const elementSnapshot = useCallback(
    () => elementSession && registry?.elements.getState(elementSession),
    [elementSession, registry],
  );
  const elementState = useSyncExternalStore(
    subscribeElements,
    elementSnapshot,
    () => undefined,
  );
  const frames = useMemo(
    () =>
      canvasFrameStates(
        plans,
        sessions,
        elementFrame === undefined
          ? undefined
          : { frame: elementFrame, state: elementState },
      ),
    [plans, sessions, elementFrame, elementState],
  );
  // A route's instance can wait for a frame that is ready already.
  const signature = frameStatesSignature(frames);
  useEffect(() => {
    dispatch({ type: "reconcile", frames, set });
  }, [signature, set, state.pending]);

  // Each route installation names its own selection.
  const installation = store.state.routeInstallation;
  const latestPlans = useRef(plans);
  latestPlans.current = plans;
  const latestRoute = useRef({ route: store.state.route, routed });
  latestRoute.current = { route: store.state.route, routed };
  useEffect(() => {
    const named = routeSelection(
      store.state.route,
      latestPlans.current,
      routed,
    );
    dispatch(
      named === undefined
        ? { type: "route" }
        : "instance" in named
          ? { type: "route", instance: named.instance }
          : { type: "route", frame: named.frame },
    );
  }, [installation, routed.path]);

  // A click selects; the navigation of a link that the same click follows
  // takes the selection back, so the click selects nothing.
  const latest = useRef({ mode, sessions, state });
  latest.current = { mode, sessions, state };
  useEffect(() => {
    if (!registry) return;
    let click: { before: CanvasSelectionState; session: ShellFrameSession };
    let clicked = false;
    return registry.subscribeEvents((session, event) => {
      const current = latest.current;
      if (event.type === "navigation" && clicked && click.session === session) {
        clicked = false;
        dispatch({ type: "restore", state: click.before });
        return;
      }
      if (event.type !== "click" || event.key === null) return;
      clicked = false;
      const frame = sessionFrame(current.sessions, session);
      const pick = registry.inspection.getSnapshot().active?.kind === "pick";
      if (!frame || !clickSelects(current.mode()) || pick) return;
      click = { before: current.state, session };
      clicked = true;
      dispatch({
        type: "select",
        generation: session.generation,
        selected: { kind: "instance", frame, key: event.key },
        reveal: true,
      });
    });
  }, [registry]);

  // Escape clears the selection under the canvas's Escape rule.
  useCanvasEscape(() => {
    const { mode, state } = latest.current;
    if (canvasClears(mode(), state.selected)) dispatch({ type: "clear" });
  });

  return useMemo(
    () => ({
      state,
      sessions,
      clear: () => dispatch({ type: "clear" }),
      reveal: () => dispatch({ type: "reveal" }),
      routeNamed: () => {
        const { route, routed: shown } = latestRoute.current;
        const named = routeSelection(route, latestPlans.current, shown);
        if (named === undefined) return undefined;
        return "instance" in named
          ? { kind: "instance" as const, ...named.instance }
          : { kind: "frame" as const, frame: named.frame };
      },
      selectFrame: (frame: string) =>
        dispatch({
          type: "select",
          generation: sessions.get(frame)?.generation,
          selected: { kind: "frame", frame },
          reveal: true,
        }),
      selectInstance: (frame: string, key: string, reveal: boolean) =>
        dispatch({
          type: "select",
          generation: sessions.get(frame)?.generation,
          selected: { kind: "instance", frame, key },
          reveal,
        }),
    }),
    [dispatch, sessions, state],
  );
}
