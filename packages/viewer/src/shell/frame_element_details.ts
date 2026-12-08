/**
 * What the viewer's rules read of a frame's element details: the checked map,
 * and the element-details line that the head of the Layers tree and Inspect's
 * Selection section show. The checked map is the map of a ready element
 * state whose region table matches the frame's ready usage, with the mount
 * that passed its runtime check. A ready state whose map names other regions,
 * such as the map of another usage revision, counts as loading, because its
 * element numbers can point at the wrong rows. The click, the hover outline,
 * Escape, the Layers model, the measurement of a selected element, and its
 * Selection section all take the map here, so they never disagree on whether
 * a frame has element details.
 */

import type { CatalogueUsage, ElementMapV1 } from "@mokly/model";

import { elementMapMatchesUsage } from "../catalogue/element_map_usage.js";

import type { FrameElementState } from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

/** A frame's checked map, with the mount whose runtime check passed. */
export type CheckedElements = Extract<FrameElementState, { kind: "ready" }>;

/**
 * The element-details line of a frame while its usage is ready: loading
 * until the frame has its checked map, unavailable for a frame without
 * element details, and none for a frame with them or without ready usage.
 */
export type ElementDetailsLine = "loading" | "unavailable" | undefined;

/** Whether each map matched each usage, so a hover reads each pair once. */
const matches = new WeakMap<ElementMapV1, WeakMap<ReadyUsage, boolean>>();

function mapMatches(map: ElementMapV1, usage: ReadyUsage): boolean {
  let usages = matches.get(map);
  if (!usages) {
    usages = new WeakMap();
    matches.set(map, usages);
  }
  let matched = usages.get(usage);
  if (matched === undefined) {
    matched = elementMapMatchesUsage(map, usage);
    usages.set(usage, matched);
  }
  return matched;
}

/** The checked map of a frame's usage and element state, if it has one. */
export function checkedElements(
  usage: CatalogueUsage | undefined,
  elements: FrameElementState | undefined,
): CheckedElements | undefined {
  if (usage?.status !== "ready" || elements?.kind !== "ready") return undefined;
  return mapMatches(elements.map, usage) ? elements : undefined;
}

/**
 * The checked map of a session: of its usage as `frameUsageState` guards it,
 * and of its element state.
 */
export function sessionCheckedElements(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession | undefined,
): CheckedElements | undefined {
  if (!registry || !session) return undefined;
  return checkedElements(
    readyFrameUsage(session),
    registry.elements.getState(session),
  );
}

/** The element-details line of a frame's usage and element state. */
export function elementDetailsLine(
  usage: CatalogueUsage,
  elements: FrameElementState,
): ElementDetailsLine {
  if (usage.status !== "ready" || checkedElements(usage, elements))
    return undefined;
  return elements.kind === "unavailable" || elements.kind === "unsupported"
    ? "unavailable"
    : "loading";
}
