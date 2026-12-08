/**
 * The scroll of a frame's page to the chosen copy of an instance, for a
 * press on its Layers row. The frame scrolls by key to the first rendered
 * copy, so the first copy, a key with one range, and a frame without a
 * checked map scroll by key. A later copy scrolls by element: to its first
 * element, or, for a copy that holds no element, to the numbered child at
 * its recorded place, which comes after the copy, else to the child before
 * it, else to the place's parent element. A place with no element at all
 * scrolls by key.
 */

import { FrameError } from "@mokly/frame/internal";
import type {
  ComponentRangeRecord,
  ElementMapV1,
  ElementPlace,
} from "@mokly/model";

import { childAt, firstElementOf } from "./copy_elements.js";
import { scrollSessionToElement } from "./frame_element_inspection.js";
import { frameInstanceRef, validFrameUsage } from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { rangeIndex } from "./holding_component.js";
import { copiesOf, readyRanges } from "./instance_copies.js";

/** Where the frame's page scrolls to bring a copy into view. */
export type CopyScrollTarget =
  { kind: "key" } | { kind: "element"; element: number };

const BY_KEY: CopyScrollTarget = { kind: "key" };

/**
 * The element beside a place: the numbered child at its position, which
 * comes after the copy, else the child before it, else its parent element.
 */
function besidePlace(
  map: ElementMapV1,
  [parent, position]: ElementPlace,
): number | undefined {
  return (
    childAt(map, parent, position) ??
    (position > 0 ? childAt(map, parent, position - 1) : undefined) ??
    parent ??
    undefined
  );
}

/** The scroll target of a chosen copy. */
export function copyScrollTarget({
  copy,
  key,
  map,
  ranges,
}: {
  copy: string | undefined;
  key: string;
  /** The frame's checked map, while it has element details. */
  map: ElementMapV1 | undefined;
  ranges: readonly ComponentRangeRecord[];
}): CopyScrollTarget {
  if (!map || copy === undefined || copiesOf(ranges, key).indexOf(copy) < 1)
    return BY_KEY;
  const index = rangeIndex(copy);
  if (index === undefined) return BY_KEY;
  const place = map.regions[index]?.[2];
  const element = place
    ? besidePlace(map, place)
    : firstElementOf(map, ranges, index);
  return element === undefined ? BY_KEY : { kind: "element", element };
}

/** Scroll the frame's page to the chosen copy of an instance. */
export async function scrollToCopy(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  key: string,
  copy: string | undefined,
): Promise<void> {
  const state = registry.elements.getState(session);
  const target = copyScrollTarget({
    copy,
    key,
    map: state.kind === "ready" ? state.map : undefined,
    ranges: validFrameUsage(session) ? readyRanges(session.usage) : [],
  });
  if (target.kind === "element")
    return scrollSessionToElement(registry, session, target.element);
  const instance = frameInstanceRef(session, key);
  if (!instance) throw new FrameError("missing-instance");
  await registry.inspection.scrollToInstance(instance, [session]);
}
