/**
 * The elements around each region of a frame's map, in one table that one
 * pass over the elements fills: the first element that each region holds,
 * and the numbered children at and before each place that the map records.
 * A region that holds no element has such a place: its parent element, or
 * `null` for `body`, and its position among that parent's numbered children.
 * The Layers tree, the click copy, and the scroll to a copy read the table.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { parentRange } from "./holding_component.js";

/** The entry of a region that has no such element, or no region around it. */
export const NO_ENTRY = -1;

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
   * For a region with a place, the numbered child at the place's position,
   * which comes after the region.
   */
  atPlace: Int32Array;
  /** For a region with a place, the numbered child before that position. */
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
 * element. The children of each parent count in number order.
 */
export function regionElements(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
): RegionElements {
  const count = map.rows.length;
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
    const place = map.regions[region]?.[2];
    if (!place) continue;
    const parent = place[0] ?? NO_ENTRY;
    placeParents[parent + 1] = 1;
    for (const position of [place[1], place[1] - 1])
      if (position >= 0)
        children.set(placeKey(parent, position, count), NO_ENTRY);
  }
  const positions = children.size ? new Int32Array(count + 1) : undefined;
  for (let element = 0; element < count; element++) {
    const [, , parentElement, owner] = map.rows[element]!;
    const parent = parentElement ?? NO_ENTRY;
    if (positions && placeParents[parent + 1]) {
      const position = positions[parent + 1]!;
      positions[parent + 1] = position + 1;
      const key = placeKey(parent, position, count);
      if (children.has(key)) children.set(key, element);
    }
    let region = owner ?? NO_ENTRY;
    while (region !== NO_ENTRY && first[region] === NO_ENTRY) {
      first[region] = element;
      region = parents[region] ?? NO_ENTRY;
    }
  }
  for (let region = 0; region < ranges.length; region++) {
    const place = map.regions[region]?.[2];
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
 * place that the map records for a copy that holds no element. `null` stands
 * for `body`, and undefined for a copy that the map places nowhere.
 */
export function copyParent(
  map: ElementMapV1,
  elements: RegionElements,
  index: number,
): number | null | undefined {
  const place = map.regions[index]?.[2];
  if (place) return place[0];
  const first = elements.first[index] ?? NO_ENTRY;
  return first === NO_ENTRY ? undefined : (map.rows[first]?.[2] ?? null);
}
