/**
 * The elements around each region of a frame's layers, in one table that one
 * pass over the layers fills: the first layer that each region holds, and
 * the children with a layer at and before each place that the list gives. A
 * region that holds no layer has such a place: its parent layer, or `null`
 * for `body`, and its position among that parent's children with a layer.
 * The Layers tree, the click copy, and the scroll to a copy read the table.
 * Every element in it is a position of the layers.
 */

import type { ComponentRangeRecord } from "@mokly/model";

import { NO_ENTRY, type FrameLayers } from "./frame_layers.js";
import { parentRange } from "./holding_component.js";

/** The elements around each region, by region index. */
export interface RegionElements {
  /** The region around each region: its parent range. */
  parents: Int32Array;
  /**
   * The first element in tree order that each region holds, itself or in a
   * region inside it.
   */
  first: Int32Array;
  /**
   * For a region with a place, the child with a layer at the place's
   * position, which comes after the region.
   */
  atPlace: Int32Array;
  /** For a region with a place, the child with a layer before that position. */
  beforePlace: Int32Array;
}

/** The key of a place: its parent element and its position. */
function placeKey(parent: number, position: number, count: number): number {
  return (parent + 1) * (count + 1) + position;
}

/**
 * The table of the elements around each region. Regions sort in tree start
 * order, so each region's parent comes before it, and a walk up from an
 * element's owner region stops at the first region that has its first
 * element. The children of each parent count in tree order.
 */
export function regionElements(
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
): RegionElements {
  const { count, owners, parents: elementParents, places } = layers;
  const parents = Int32Array.from(
    ranges,
    (_, index) => parentRange(ranges, index) ?? NO_ENTRY,
  );
  const first = new Int32Array(ranges.length).fill(NO_ENTRY);
  const atPlace = new Int32Array(ranges.length).fill(NO_ENTRY);
  const beforePlace = new Int32Array(ranges.length).fill(NO_ENTRY);
  // The child at each wanted place key, once the pass finds it.
  const children = new Map<number, number>();
  const placeParents = new Uint8Array(count + 1);
  for (let region = 0; region < ranges.length; region++) {
    const place = places[region];
    if (!place) continue;
    const parent = place[0] ?? NO_ENTRY;
    placeParents[parent + 1] = 1;
    for (const position of [place[1], place[1] - 1])
      if (position >= 0)
        children.set(placeKey(parent, position, count), NO_ENTRY);
  }
  // The children of each place's parent so far.
  const seen = children.size ? new Int32Array(count + 1) : undefined;
  for (let element = 0; element < count; element++) {
    const parent = elementParents[element]!;
    if (seen && placeParents[parent + 1]) {
      const position = seen[parent + 1]!;
      seen[parent + 1] = position + 1;
      const key = placeKey(parent, position, count);
      if (children.has(key)) children.set(key, element);
    }
    let region = owners[element]!;
    while (region !== NO_ENTRY && first[region] === NO_ENTRY) {
      first[region] = element;
      region = parents[region] ?? NO_ENTRY;
    }
  }
  for (let region = 0; region < ranges.length; region++) {
    const place = places[region];
    if (!place) continue;
    const parent = place[0] ?? NO_ENTRY;
    const child = (position: number) =>
      position < 0
        ? NO_ENTRY
        : (children.get(placeKey(parent, position, count)) ?? NO_ENTRY);
    atPlace[region] = child(place[1]);
    beforePlace[region] = child(place[1] - 1);
  }
  return { parents, first, atPlace, beforePlace };
}

/**
 * The element that holds the copy at range `index` directly, its nearest
 * enclosing element: the parent of its first element, or the parent of the
 * place that the list gives a copy that holds no element. `null` stands for
 * `body`, and undefined for a copy that the list places nowhere.
 */
export function copyParent(
  layers: FrameLayers,
  elements: RegionElements,
  index: number,
): number | null | undefined {
  const place = layers.places[index];
  if (place) return place[0];
  const first = elements.first[index] ?? NO_ENTRY;
  if (first === NO_ENTRY) return undefined;
  const parent = layers.parents[first] ?? NO_ENTRY;
  return parent === NO_ENTRY ? null : parent;
}
