/**
 * The scroll of a frame's page to the chosen copy of an instance, for a
 * press on its Layers row. The frame scrolls by key to the first rendered
 * copy, so the first copy, a key with one range, and a frame without listed
 * layers scroll by key. A later copy scrolls by element: to its first
 * element, or, for a copy that holds no element, to the child with a layer
 * at its listed place, which comes after the copy, else to the child before
 * it, else to the place's parent element. A place with no element at all
 * scrolls by key.
 */

import { FrameError } from "@mokly/frame/internal";
import type { ComponentRangeRecord } from "@mokly/model";

import { regionElements, type RegionElements } from "./copy_elements.js";
import { sessionListedElements } from "./frame_element_details.js";
import { scrollSessionToElement } from "./frame_element_inspection.js";
import { frameInstanceRef, readyFrameRanges } from "./frame_instances.js";
import { NO_ENTRY, type FrameLayers } from "./frame_layers.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import { rangeIndex } from "./holding_component.js";
import { copiesOf } from "./instance_copies.js";

/**
 * Where the frame's page scrolls to bring a copy into view: by key, or to an
 * element by its session id.
 */
export type CopyScrollTarget =
  { kind: "key" } | { kind: "element"; element: number };

const BY_KEY: CopyScrollTarget = { kind: "key" };

/**
 * The element beside the place of the region at `index`, whose parent
 * element is `parent`: the child with a layer at its position, which comes
 * after the copy, else the child before it, else its parent element.
 */
function besidePlace(
  elements: RegionElements,
  index: number,
  parent: number | null,
): number {
  const at = elements.atPlace[index] ?? NO_ENTRY;
  if (at !== NO_ENTRY) return at;
  const before = elements.beforePlace[index] ?? NO_ENTRY;
  return before !== NO_ENTRY ? before : (parent ?? NO_ENTRY);
}

/** The scroll target of a chosen copy. */
export function copyScrollTarget({
  copy,
  key,
  layers,
  ranges,
}: {
  copy: string | undefined;
  key: string;
  /** The frame's listed layers, while it has element details. */
  layers: FrameLayers | undefined;
  ranges: readonly ComponentRangeRecord[];
}): CopyScrollTarget {
  if (!layers || copy === undefined || copiesOf(ranges, key).indexOf(copy) < 1)
    return BY_KEY;
  const index = rangeIndex(copy);
  if (index === undefined) return BY_KEY;
  const elements = regionElements(layers, ranges);
  const place = layers.places[index];
  const position = place
    ? besidePlace(elements, index, place[0])
    : (elements.first[index] ?? NO_ENTRY);
  const layer = layers.layers[position];
  return layer ? { kind: "element", element: layer.element } : BY_KEY;
}

/** Scroll the frame's page to the chosen copy of an instance. */
export async function scrollToCopy(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  key: string,
  copy: string | undefined,
): Promise<void> {
  const target = copyScrollTarget({
    copy,
    key,
    layers: sessionListedElements(registry, session)?.layers,
    ranges: readyFrameRanges(session),
  });
  if (target.kind === "element")
    return scrollSessionToElement(registry, session, target.element);
  const instance = frameInstanceRef(session, key);
  if (!instance) throw new FrameError("missing-instance");
  await registry.inspection.scrollToInstance(instance, [session]);
}
