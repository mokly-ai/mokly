/**
 * The box and the name of a hover outline's target on its frame. An instance
 * takes the smallest rectangle that holds the boxes of its chosen copy's
 * range, from the frame's boundary list, because the frame's `hover` event
 * carries the boxes of every copy of the key. A key with one copy takes the
 * event's boxes, while the usage that the event measured stands. An element
 * takes the smallest rectangle that holds its boxes. The instance's name is
 * its component's title, and the element's its tag and first class. These
 * requests go straight to the mount, not through a host's element pick, so a
 * failed measurement shows no outline and never ends a pick.
 */

import type { Box, FrameEvent } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import type { CanvasHoverTarget } from "./canvas_hover.js";
import type { ListedElements } from "./frame_element_details.js";
import { layerName, layerOf } from "./frame_layers.js";
import type { ShellFrameSession } from "./frame_registry.js";
import {
  boundaryBox,
  elementBoundaryBox,
  smallestBox,
} from "./instance_box_sizes.js";
import { copiesOf } from "./instance_copies.js";

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

/** What the measurement of a target reads of its frame. */
export interface HoverEvidence {
  /** The `hover` event, and the usage revision of its session at the event. */
  hover: Extract<FrameEvent, { type: "hover" }> & { revision: number };
  /** The session's usage revision when the target was found. */
  revision: number;
  usage: ReadyUsage;
  listed: ListedElements | undefined;
  titles: ReadonlyMap<string, string>;
}

/** The box and the name of `target`, or none when it shows no box. */
export async function hoverBox(
  target: CanvasHoverTarget,
  mounted: NonNullable<ShellFrameSession["mounted"]>,
  { hover, listed, revision, titles, usage }: HoverEvidence,
): Promise<{ box: Box | undefined; name: string }> {
  if (target.kind === "element") {
    const { element } = target;
    const layer = listed && layerOf(listed.layers, element);
    if (!listed || !layer) return { box: undefined, name: "" };
    const boundaries = await listed.mounted.listElementBoundaries([element]);
    return {
      box: elementBoundaryBox(boundaries, element),
      name: layerName(layer),
    };
  }
  const { copy, key } = target;
  const component = usage.instances.find(
    (instance) => instance.key === key,
  )?.componentId;
  const name =
    component === undefined ? key : (titles.get(component) ?? component);
  const single = copiesOf(usage.ranges, key).length < 2;
  if (single && hover.revision === revision && hover.key === key)
    return { box: smallestBox(hover.boxes), name };
  const boundaries = await mounted.listInstanceBoundaries();
  return { box: boundaryBox(boundaries, key, copy), name };
}
