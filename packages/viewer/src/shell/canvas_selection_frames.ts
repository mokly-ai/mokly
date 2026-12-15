/**
 * The frames that the canvas selection follows: the mounted session of each
 * frame of a workspace's canvas, or of a use case's step frames, the state that
 * the selection reads of each frame, the selection that a route names, and the
 * frame that a variant set's selected frame moves to in the compact layout.
 */

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasFrameState, RouteInstance } from "./canvas_selection.js";
import type { FrameElementState } from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { instanceCopies } from "./instance_copies.js";
import type { ShellRoute } from "./routes.js";

/** Whether a session shows a frame of the canvas, such as a step frame. */
function showsFrame(
  session: ShellFrameSession,
  plan: CanvasFramePlan,
): boolean {
  const identity = session.identity;
  return (
    identity.stepIndex === plan.step?.index &&
    identity.entryPath === (plan.variantPath ?? plan.entry.path) &&
    identity.variantPath === plan.variantPath &&
    identity.viewport === plan.viewport &&
    identity.colorScheme === plan.scheme
  );
}

/** The newest mounted session of each frame, by the frame's key. */
export function frameSessions(
  sessions: readonly ShellFrameSession[],
  plans: readonly CanvasFramePlan[],
): ReadonlyMap<string, ShellFrameSession> {
  const found = new Map<string, ShellFrameSession>();
  for (const plan of plans) {
    const newest = sessions
      .filter((session) => showsFrame(session, plan))
      .sort((left, right) => right.generation - left.generation)[0];
    if (newest) found.set(plan.key, newest);
  }
  return found;
}

/** The key of the frame that a session shows, if it shows one. */
export function sessionFrame(
  sessions: ReadonlyMap<string, ShellFrameSession>,
  session: ShellFrameSession,
): string | undefined {
  for (const [key, candidate] of sessions)
    if (candidate === session) return key;
  return undefined;
}

/** The ready usage of a session, as the copies of each of its instances. */
function readyCopies(
  session: ShellFrameSession | undefined,
): ReadonlyMap<string, readonly string[]> | undefined {
  const usage = readyFrameUsage(session);
  return usage && instanceCopies(usage);
}

/** A selected element, its frame, and the element state of that frame. */
interface ElementSelection {
  frame: string;
  /** The session id of the selected element. */
  element: number;
  state: FrameElementState | undefined;
}

/** The element state of a selected element's frame, as the selection reads it. */
function selectedElementState(
  selection: ElementSelection,
): CanvasFrameState["elements"] {
  const { element, state } = selection;
  return state?.kind === "ready"
    ? { kind: "ready", holds: state.layers.positions.has(element) }
    : state;
}

/**
 * The state that the selection reads of each frame of the canvas. The frame
 * of a selected element also gives its element state, and whether its listed
 * layers hold the element.
 */
export function canvasFrameStates(
  plans: readonly CanvasFramePlan[],
  sessions: ReadonlyMap<string, ShellFrameSession>,
  elementSelection: ElementSelection | undefined,
): ReadonlyMap<string, CanvasFrameState> {
  return new Map(
    plans.map((plan) => {
      const session = sessions.get(plan.key);
      return [
        plan.key,
        {
          generation: session?.generation,
          shown: plan.hidden !== true,
          usage: readyCopies(session),
          elements:
            elementSelection?.frame === plan.key
              ? selectedElementState(elementSelection)
              : undefined,
        },
      ];
    }),
  );
}

/** A signature of the frames' states, which changes when one of them does. */
export function frameStatesSignature(
  states: ReadonlyMap<string, CanvasFrameState>,
): string {
  return [...states]
    .map(
      ([key, state]) =>
        `${key}:${state.generation ?? "-"}:${state.shown}:${
          state.usage
            ? [...state.usage]
                .map(([instance, copies]) => `${instance}=${copies.join("+")}`)
                .join(",")
            : "-"
        }:${
          state.elements?.kind === "ready"
            ? `ready:${state.elements.holds}`
            : (state.elements?.kind ?? "-")
        }`,
    )
    .join("|");
}

/** Whether a frame shows the routed entry: a screen's frame, or a set's row. */
function routedPath(plan: CanvasFramePlan, path: string): boolean {
  return plan.kind !== "component" || plan.variantPath === path;
}

/**
 * The frame of a routed entry in a scheme: a screen's frame of a viewport,
 * or a variant set's row of the entry. A scheme without a frame, such as
 * Dark on a light-only screen, takes the Light frame.
 */
function routedFrame(
  plans: readonly CanvasFramePlan[],
  path: string,
  viewport: "desktop" | "mobile",
  scheme: "dark" | "light",
): CanvasFramePlan | undefined {
  const frames = plans.filter(
    (plan) =>
      routedPath(plan, path) &&
      (plan.kind === "component" || plan.viewport === viewport),
  );
  return (
    frames.find((plan) => plan.scheme === scheme) ??
    frames.find((plan) => plan.scheme === "light")
  );
}

/**
 * The selection that a route names: the instance of a Used by link, or the
 * frame of a variant set's routed saved variant in `routed.scheme`: Light on
 * the wide canvas, and the selection's scheme in the compact layout, which
 * picks that frame. A link's instance selects on a shown frame: the frame of
 * the route's viewport and scheme, else of the shown viewport and the preview
 * scheme, when it shows, then the other shown frames of the entry, those of
 * the same scheme first. The compact layout shows the frame of the preview
 * scheme alone. When no shown frame holds the instance, the hidden screen
 * frames of a shown scheme follow, and the canvas shows the viewport of the
 * one that holds it.
 */
export function routeSelection(
  route: ShellRoute,
  plans: readonly CanvasFramePlan[],
  routed: {
    compact: boolean;
    path: string;
    /** The preview scheme of the selection. */
    preview: "dark" | "light";
    savedVariant: boolean;
    scheme: "dark" | "light";
  },
): { instance: RouteInstance } | { frame: string } | undefined {
  const viewport = route.viewport === "desktop" ? "desktop" : "mobile";
  if (route.instance) {
    const scheme = routed.compact
      ? routed.preview
      : (route.colorScheme ?? routed.preview);
    const preferred = routedFrame(plans, routed.path, viewport, scheme);
    const frames = plans.filter((plan) => routedPath(plan, routed.path));
    // The preferred frame first, then the frames of its scheme, then those of
    // its viewport, each in the canvas's order.
    const rank = (plan: CanvasFramePlan) =>
      (plan === preferred ? 0 : 4) +
      (plan.scheme === preferred?.scheme ? 0 : 2) +
      (plan.viewport === preferred?.viewport ? 0 : 1);
    const ordered = (list: readonly CanvasFramePlan[]) =>
      list
        .map((plan, order) => ({ plan, order }))
        .sort(
          (left, right) =>
            rank(left.plan) - rank(right.plan) || left.order - right.order,
        )
        .map(({ plan }) => plan.key);
    // A hidden frame holds no selection. Showing one changes only the
    // viewport, so only the screen frames of a shown scheme can follow.
    const shown = frames.filter((plan) => plan.hidden !== true);
    const schemes = new Set(shown.map((plan) => plan.scheme));
    const hidden = frames.filter(
      (plan) =>
        plan.hidden === true &&
        plan.kind !== "component" &&
        schemes.has(plan.scheme),
    );
    const [frame, ...next] = ordered(shown);
    if (!frame) return undefined;
    return {
      instance: { frame, key: route.instance, next, hidden: ordered(hidden) },
    };
  }
  if (!routed.savedVariant) return undefined;
  const frame = routedFrame(plans, routed.path, viewport, routed.scheme);
  return frame?.kind === "component" ? { frame: frame.key } : undefined;
}

/**
 * The frame that a variant set's selected frame moves to in the compact
 * layout, where the selection's scheme names the picked frame: the frame of
 * its row in that scheme, while that is another frame. A row without a frame
 * of the scheme keeps its frame.
 */
export function schemeFrame(
  plans: readonly CanvasFramePlan[],
  selected: string | undefined,
  scheme: "dark" | "light",
): string | undefined {
  const frame = plans.find((plan) => plan.key === selected);
  if (frame?.kind !== "component" || frame.scheme === scheme) return undefined;
  return plans.find(
    (plan) =>
      plan.kind === "component" &&
      plan.variantPath === frame.variantPath &&
      plan.scheme === scheme,
  )?.key;
}
