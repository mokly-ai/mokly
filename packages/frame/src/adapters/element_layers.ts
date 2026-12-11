import type { ElementLayers } from "../frame_adapter.js";
import type { ProbeMetadata } from "../probe/metadata.js";
import type { WireLayers } from "../probe/schema.js";

const NAMESPACES = ["html", "svg", "mathml", "other"] as const;

/**
 * Whether a joined layer list of a version 7 frame meets the rules of its
 * list beyond the shape of each entry: unique session ids, parents that come
 * earlier, regions of the mount's usage, and one place for each region
 * without a layer, at a position that its parent holds.
 */
export function validLayers(
  { layers, places }: WireLayers,
  usage: ProbeMetadata,
): boolean {
  if (usage.error) return false;
  const regions = new Set(usage.ranges.map((_, index) => `r-${index}`));
  const children = new Map<number | null, number>();
  const owners = new Set<string>();
  for (const [element, , , parent, region] of layers) {
    if (
      children.has(element) ||
      (parent !== null && !children.has(parent)) ||
      (region !== null && !regions.has(region))
    )
      return false;
    children.set(element, 0);
    children.set(parent, (children.get(parent) ?? 0) + 1);
    if (region !== null) owners.add(region);
  }
  const placed = new Set<string>();
  return places.every(([region, parent, position]) => {
    if (
      !regions.has(region) ||
      owners.has(region) ||
      placed.has(region) ||
      (parent !== null && !children.has(parent)) ||
      position > (children.get(parent) ?? 0)
    )
      return false;
    placed.add(region);
    return true;
  });
}

/** The adapter interface form of a layer list: one object for each entry. */
export const layerObjects = ({
  layers,
  places,
}: WireLayers): ElementLayers => ({
  layers: layers.map(
    ([element, tag, namespace, parent, region, id, className, text]) => ({
      element,
      tag,
      namespace: NAMESPACES[namespace],
      parent,
      region,
      id,
      className,
      text,
    }),
  ),
  places: places.map(([region, parent, position]) => ({
    region,
    parent,
    position,
  })),
});
