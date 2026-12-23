/** What the viewer measures for one marker in the frame of its scope. */

import type { InstanceRef } from "../host/types.js";

import { matchesFrameElement } from "./frame_element_targets.js";
import { frameHasInstance, matchesFrameInstance } from "./frame_instances.js";
import {
  elementMarkerMeasurement,
  type MarkerMeasurement,
} from "./frame_marker_elements.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { MarkerTarget } from "./host_targets.js";

/** Whether a frame shows the scope of a marker's target. */
export function showsScope(
  session: ShellFrameSession,
  target: MarkerTarget,
): boolean {
  if ("element" in target) return matchesFrameElement(session, target.element);
  return "instance" in target && matchesFrameInstance(session, target.instance);
}

export function measureMarker(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  target: MarkerTarget,
): MarkerMeasurement | undefined {
  if ("element" in target)
    return elementMarkerMeasurement(registry, session, target.element);
  return "instance" in target
    ? measureInstance(registry, session, target.instance)
    : undefined;
}

function measureInstance(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  instance: InstanceRef,
): MarkerMeasurement {
  const present = frameHasInstance(session, instance.key);
  const snapshot = registry.geometry.snapshot(session);
  const result = snapshot.result;
  const boundary =
    result?.kind === "ready"
      ? result.boundaries.find(({ key }) => key === instance.key)
      : undefined;
  const error =
    result?.kind === "error"
      ? result.error
      : result?.kind === "ready" && present && !boundary
        ? new Error("Marker boundary unavailable.")
        : undefined;
  return {
    present,
    ...(present ? {} : { cause: "absent" }),
    pending: snapshot.pending,
    ...(boundary
      ? { boxes: boundary.ranges.flatMap(({ boxes }) => boxes) }
      : {}),
    ...(error === undefined
      ? {}
      : { failure: { cycle: snapshot.cycle, error } }),
  };
}
