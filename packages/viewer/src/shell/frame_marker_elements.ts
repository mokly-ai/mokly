import type { Box } from "@mokly/frame";

import type { ElementRef, ViewerMarker } from "../host/types.js";

import type { ElementGeometryDemand } from "./frame_element_geometry.js";
import { matchesFrameElement } from "./frame_element_targets.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

export type MarkerTarget =
  | Omit<Extract<ViewerMarker, { instance: unknown }>, "content">
  | Omit<Extract<ViewerMarker, { element: unknown }>, "content">;

export function markerTarget(marker: ViewerMarker): MarkerTarget {
  return "element" in marker
    ? { id: marker.id, element: { ...marker.element } }
    : { id: marker.id, instance: { ...marker.instance } };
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
          : "element" in right &&
            left.documentKey === right.documentKey &&
            left.element === right.element)
      );
    })
  );
}

export function markerElementDemand(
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
    const numbers = matched.get(session) ?? new Set<number>();
    numbers.add(element.element);
    matched.set(session, numbers);
  }
  return matched;
}

export interface MarkerMeasurement {
  present: boolean;
  pending: boolean;
  boxes?: readonly Box[];
  failure?: { cycle: number; error: unknown };
}

export function elementMarkerMeasurement(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  reference: ElementRef,
): MarkerMeasurement {
  const state = registry.elements.getState(session);
  const snapshot = registry.elementGeometry.snapshot(session);
  const pending = snapshot.pending || state.kind === "pending";
  if (state.kind !== "ready") return { present: pending, pending };
  const present = Boolean(state.map.rows[reference.element]);
  const result = snapshot.result;
  const boundary =
    present && result?.kind === "ready"
      ? result.boundaries.find(({ element }) => element === reference.element)
      : undefined;
  return {
    present,
    pending,
    ...(boundary ? { boxes: boundary.boxes } : {}),
    ...(present && result?.kind === "error"
      ? { failure: { cycle: snapshot.cycle, error: result.error } }
      : {}),
  };
}
