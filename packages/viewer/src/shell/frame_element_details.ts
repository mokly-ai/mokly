/**
 * What the viewer's rules read of a frame's element details: the listed
 * layers, and the element-details line that the head of the Layers tree and
 * Inspect's Selection section show. The listed layers are the layers of a
 * ready element state whose usage names the same regions as the frame's
 * ready usage, with the mount that listed them. A ready state of usage that
 * names other regions, such as the usage of another revision, counts as
 * loading, because its region ids can name other regions. The click, the
 * hover outline, Escape, the Layers model, the measurement of a selected
 * element, and its Selection section all take the layers here, so they never
 * disagree on whether a frame has element details.
 */

import type { CatalogueUsage, ComponentRangeTarget } from "@mokly/model";
import type { ElementDetailsStatus } from "@mokly/ui/inspect-selection";

import type { FrameElementState } from "./frame_element_session.js";
import { readyFrameUsage } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

/** A frame's listed layers, with the mount that listed them. */
export type ListedElements = Extract<FrameElementState, { kind: "ready" }>;

/** Whether each pair of usages names the same regions, read once a pair. */
const matches = new WeakMap<ReadyUsage, WeakMap<ReadyUsage, boolean>>();

/** The key of a region: its instance or slot key, or none for the root. */
function regionKey(target: ComponentRangeTarget): string | null {
  if (target.kind === "instance") return target.instanceKey;
  return target.kind === "slot" ? target.slotKey : null;
}

/** Whether two usages name the same region, by its kind and key, at each index. */
function sameRegions(listed: ReadyUsage, usage: ReadyUsage): boolean {
  if (listed === usage) return true;
  let usages = matches.get(listed);
  if (!usages) {
    usages = new WeakMap();
    matches.set(listed, usages);
  }
  let matched = usages.get(usage);
  if (matched === undefined) {
    matched =
      listed.ranges.length === usage.ranges.length &&
      usage.ranges.every(({ target }, index) => {
        const other = listed.ranges[index]?.target;
        return (
          other?.kind === target.kind && regionKey(other) === regionKey(target)
        );
      });
    usages.set(usage, matched);
  }
  return matched;
}

/** The listed layers of a frame's usage and element state, if it has them. */
export function listedElements(
  usage: CatalogueUsage | undefined,
  elements: FrameElementState | undefined,
): ListedElements | undefined {
  if (usage?.status !== "ready" || elements?.kind !== "ready") return undefined;
  return sameRegions(elements.usage, usage) ? elements : undefined;
}

/**
 * The listed layers of a session: of its usage as `frameUsageState` guards
 * it, and of its element state.
 */
export function sessionListedElements(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession | undefined,
): ListedElements | undefined {
  if (!registry || !session) return undefined;
  return listedElements(
    readyFrameUsage(session),
    registry.elements.getState(session),
  );
}

/**
 * The element-details line of a frame's usage and element state, while its
 * usage is ready: loading until the frame has its listed layers, unavailable
 * for a frame without element details, and none for a frame with them or
 * without ready usage.
 */
export function elementDetailsLine(
  usage: CatalogueUsage,
  elements: FrameElementState,
): ElementDetailsStatus | undefined {
  if (usage.status !== "ready" || listedElements(usage, elements))
    return undefined;
  return elements.kind === "unavailable" || elements.kind === "unsupported"
    ? "unavailable"
    : "loading";
}
