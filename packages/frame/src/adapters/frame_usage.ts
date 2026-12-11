import type { CatalogueUsage } from "@mokly/model";

import type { InstanceBoundary } from "../frame_adapter.js";
import {
  readMetadata,
  metadataKeys,
  unavailableMetadata,
  compactRanges,
  type ProbeMetadata,
} from "../probe/metadata.js";
import type { WireVersion } from "../probe/schema.js";
import {
  BYTE_LIMIT,
  CANVAS_EVENTS,
  DEFAULT_EVENTS,
  EVENTS,
  VERSION_5_EVENTS,
  VERSION_6_EVENTS,
  VERSION_7_EVENTS,
  type ProbeEventType,
} from "../probe/values.js";

import { FrameError } from "./frame_error.js";

/** Snapshot only the instance/range identities needed by the mounted session. */
export function frameUsage(usage: CatalogueUsage): ProbeMetadata {
  if (usage.status !== "ready") return unavailableMetadata("unavailable");
  if (usage.instances.length > 1024 || usage.ranges.length > 4096)
    return unavailableMetadata("limit");
  const ranges = compactRanges(usage.ranges);
  if (!ranges) throw new FrameError("invalid-boundary");
  const json = JSON.stringify({
    ranges,
    links: [],
  });
  if (new TextEncoder().encode(json).length > BYTE_LIMIT)
    return unavailableMetadata("limit");
  const metadata = readMetadata(json);
  if (!metadata) throw new FrameError("invalid-boundary");
  const expected = usage.instances.map((instance) => instance.key).sort();
  if (metadataKeys(metadata).join() !== expected.join())
    throw new FrameError("invalid-boundary");
  return metadata;
}
export function knownKey(usage: ProbeMetadata, key: string): boolean {
  return !usage.error && metadataKeys(usage).includes(key);
}
const NAVIGATION = ["navigation", "external-link"] as const;
const NAVIGATION_AND_CANVAS = [...NAVIGATION, ...CANVAS_EVENTS] as const;

/**
 * Navigation and canvas input are independent of inspection evidence. The
 * plain wheel goes to the canvas only while `canvasScroll` asks for it too.
 */
export function frameEvents(
  usage: ProbeMetadata,
  canvasInput?: boolean,
  canvasScroll?: boolean,
): readonly ProbeEventType[] {
  if (canvasInput !== true) return usage.error ? NAVIGATION : DEFAULT_EVENTS;
  const events = usage.error ? NAVIGATION_AND_CANVAS : EVENTS;
  return canvasScroll === true
    ? events
    : events.filter((event) => event !== "canvas-scroll");
}
export function validateBoundaryUsage(
  boundaries: readonly InstanceBoundary[],
  usage: ProbeMetadata,
): boolean {
  const keys = metadataKeys(usage);
  if (usage.error || boundaries.length !== keys.length) return false;
  return boundaries.every((boundary, index) => {
    const expected = usage.ranges.flatMap(([key], index) =>
      key === boundary.key ? [`r-${index}`] : [],
    );
    return (
      boundary.key === keys[index] &&
      boundary.ranges.length === expected.length &&
      boundary.ranges.every(
        (range, position) => range.id === expected[position],
      )
    );
  });
}
/** The event names that each wire version adds to the version before it. */
const ADDED_EVENTS = [
  [5, VERSION_5_EVENTS],
  [6, VERSION_6_EVENTS],
  [7, VERSION_7_EVENTS],
] as const;

/** The events of `events` that a probe of wire `version` knows. */
export function wireEvents(
  events: readonly ProbeEventType[],
  version: WireVersion,
): readonly ProbeEventType[] {
  const newer: readonly ProbeEventType[] = ADDED_EVENTS.flatMap(
    ([since, names]) => (since > version ? names : []),
  );
  return events.filter((type) => !newer.includes(type));
}
