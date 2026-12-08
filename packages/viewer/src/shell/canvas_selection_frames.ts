/**
 * The frames that the canvas selection follows: the mounted session of each
 * frame of a workspace's canvas, the state that the selection reads of each
 * frame, the selection that a route names, and the frame that a variant
 * set's selected frame moves to in the compact layout.
 */

import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasFrameState } from "./canvas_selection.js";
import type { FrameElementState } from "./frame_element_session.js";
import { validFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { instanceCopies } from "./instance_copies.js";
import type { ShellRoute } from "./routes.js";

/** Whether a session shows a frame of the canvas. */
function showsFrame(
  session: ShellFrameSession,
  plan: CanvasFramePlan,
): boolean {
  const identity = session.identity;
  return (
    identity.stepIndex === undefined &&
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
  if (
    !session ||
    session.status !== "ready" ||
    !validFrameUsage(session) ||
    session.usage.status !== "ready"
  )
    return undefined;
  return instanceCopies(session.usage);
}

/** The state that the selection reads of each frame of the canvas. */
export function canvasFrameStates(
  plans: readonly CanvasFramePlan[],
  sessions: ReadonlyMap<string, ShellFrameSession>,
  elementSelection:
    { frame: string; state: FrameElementState | undefined } | undefined,
): ReadonlyMap<string, CanvasFrameState> {
  return new Map(
    plans.map((plan) => {
      const session = sessions.get(plan.key);
      const elements =
        elementSelection?.frame === plan.key
          ? elementSelection.state
          : undefined;
      return [
        plan.key,
        {
          generation: session?.generation,
          shown: plan.hidden !== true,
          usage: readyCopies(session),
          elements:
            elements?.kind === "ready"
              ? { kind: "ready", count: elements.map.count }
              : elements,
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
            ? `ready:${state.elements.count}`
            : (state.elements?.kind ?? "-")
        }`,
    )
    .join("|");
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
  const frames = plans.filter((plan) =>
    plan.kind === "component"
      ? plan.variantPath === path
      : plan.viewport === viewport,
  );
  return (
    frames.find((plan) => plan.scheme === scheme) ??
    frames.find((plan) => plan.scheme === "light")
  );
}

/**
 * The selection that a route names: the instance of a Used by link on the
 * frame of the link's viewport and scheme, or the frame of a variant set's
 * routed saved variant in `routed.scheme`: Light on the wide canvas, and the
 * selection's scheme in the compact layout, which picks that frame. The
 * compact layout shows the frame of the selection's scheme alone, so a
 * link's instance selects there on that frame.
 */
export function routeSelection(
  route: ShellRoute,
  plans: readonly CanvasFramePlan[],
  routed: {
    compact: boolean;
    path: string;
    savedVariant: boolean;
    scheme: "dark" | "light";
  },
):
  { instance: { frame: string; key: string } } | { frame: string } | undefined {
  const viewport = route.viewport === "desktop" ? "desktop" : "mobile";
  if (route.instance) {
    const frame = routedFrame(
      plans,
      routed.path,
      viewport,
      routed.compact ? routed.scheme : (route.colorScheme ?? "light"),
    );
    return frame
      ? { instance: { frame: frame.key, key: route.instance } }
      : undefined;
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
