import type { Box } from "@mokly/frame";

import { sameJsonValue } from "../catalogue/json_values.js";
import type { ElementMatch, ElementRef, ViewerMarker } from "../host/types.js";

import { namedDescription } from "./element_description.js";
import { matchElement, type ElementMatchResult } from "./element_match.js";
import type { ElementGeometryDemand } from "./frame_element_geometry.js";
import type { FrameElementState } from "./frame_element_session.js";
import { matchesFrameElement } from "./frame_element_targets.js";
import type { FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

export type MarkerTarget =
  | Omit<Extract<ViewerMarker, { instance: unknown }>, "content">
  | Omit<Extract<ViewerMarker, { element: unknown }>, "content">;

type ListedState = Extract<FrameElementState, { kind: "ready" }>;

export function markerTarget(marker: ViewerMarker): MarkerTarget {
  return "element" in marker
    ? { id: marker.id, element: namedDescription(marker.element) }
    : { id: marker.id, instance: { ...marker.instance } };
}

/** Whether two descriptions name the same element in the same way. */
function sameDescription(left: ElementRef, right: ElementRef): boolean {
  return (
    left.tag === right.tag &&
    left.id === right.id &&
    left.className === right.className &&
    left.text === right.text &&
    sameJsonValue(left.owner, right.owner) &&
    sameJsonValue(left.path, right.path)
  );
}

export function sameMarkerTargets(
  previous: readonly MarkerTarget[],
  next: readonly MarkerTarget[],
): boolean {
  return (
    previous.length === next.length &&
    previous.every((target, index) => {
      const candidate = next[index];
      if (candidate?.id !== target.id) return false;
      const left = "element" in target ? target.element : target.instance;
      const right =
        "element" in candidate ? candidate.element : candidate.instance;
      return (
        left.screenPath === right.screenPath &&
        left.stepIndex === right.stepIndex &&
        left.viewport === right.viewport &&
        left.colorScheme === right.colorScheme &&
        ("key" in left
          ? "key" in right && left.key === right.key
          : !("key" in right) && sameDescription(left, right))
      );
    })
  );
}

/** Each marker's match, once per list of layers and target. */
const matches = new WeakMap<
  FrameLayers,
  WeakMap<ElementRef, ElementMatchResult>
>();

function markerMatch(
  state: ListedState,
  element: ElementRef,
): ElementMatchResult {
  let known = matches.get(state.layers);
  if (!known) {
    known = new WeakMap();
    matches.set(state.layers, known);
  }
  let match = known.get(element);
  if (!match) {
    match = matchElement(element, state.layers, state.usage.ranges);
    known.set(element, match);
  }
  return match;
}

/**
 * Each marker frame with the session ids of its matches. A frame without
 * listed layers has an empty set until its list arrives.
 */
export function markerElementDemand(
  registry: ShellFrameRegistry,
  targets: readonly MarkerTarget[],
  sessions: readonly ShellFrameSession[],
): ElementGeometryDemand {
  const matched = new Map<ShellFrameSession, Set<number>>();
  for (const target of targets) {
    if (!("element" in target)) continue;
    const { element } = target;
    const session = sessions.find((frame) =>
      matchesFrameElement(frame, element),
    );
    if (!session) continue;
    const elements = matched.get(session) ?? new Set<number>();
    matched.set(session, elements);
    const state = registry.elements.getState(session);
    if (state.kind !== "ready") continue;
    const match = markerMatch(state, element);
    if (match.kind !== "unavailable") elements.add(match.element);
  }
  return matched;
}

export interface MarkerMeasurement {
  present: boolean;
  pending: boolean;
  boxes?: readonly Box[];
  failure?: { cycle: number; error: unknown };
  match?: ElementMatch;
}

export function elementMarkerMeasurement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  reference: ElementRef,
): MarkerMeasurement {
  const state = registry.elements.getState(session);
  const snapshot = registry.elementGeometry.snapshot(session);
  if (state.kind !== "ready") return { present: false, pending: false };
  const { pending, result } = snapshot;
  const match = markerMatch(state, reference);
  if (match.kind === "unavailable") return { present: false, pending };
  const boxes =
    result?.kind === "ready"
      ? result.boundaries.find((boundary) => boundary.element === match.element)
          ?.boxes
      : undefined;
  return {
    present: true,
    pending,
    match: match.kind,
    ...(boxes ? { boxes } : {}),
    ...(result?.kind === "error"
      ? { failure: { cycle: snapshot.cycle, error: result.error } }
      : {}),
  };
}
