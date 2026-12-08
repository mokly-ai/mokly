/**
 * The elements around one copy of an instance on the frame's map: the first
 * element that the copy holds, the element that holds the copy directly,
 * and the numbered children of an element by position. A copy that holds no
 * element has the place that the map records for it: its parent element, or
 * `null` for `body`, and its position among that parent's numbered children.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { parentRange } from "./holding_component.js";

/**
 * The first element in tree order that the region at `index` holds, itself
 * or in a region inside it. Regions sort in tree start order, so the regions
 * inside one region follow it, each after its parent.
 */
export function firstElementOf(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
  index: number,
): number | undefined {
  const inside = new Uint8Array(ranges.length);
  inside[index] = 1;
  for (let region = index + 1; region < ranges.length; region++) {
    const parent = parentRange(ranges, region);
    if (parent !== undefined && inside[parent]) inside[region] = 1;
  }
  for (let element = 0; element < map.rows.length; element++) {
    const region = map.rows[element]?.[3];
    if (region !== null && region !== undefined && inside[region])
      return element;
  }
  return undefined;
}

/**
 * The element that holds the copy at range `index` directly, its nearest
 * enclosing element: the parent of its first element, or the parent of the
 * place that the map records for a copy that holds no element. `null` stands
 * for `body`, and undefined for a copy that the map places nowhere.
 */
export function copyParent(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
  index: number,
): number | null | undefined {
  const place = map.regions[index]?.[2];
  if (place) return place[0];
  const first = firstElementOf(map, ranges, index);
  return first === undefined ? undefined : (map.rows[first]?.[2] ?? null);
}

/**
 * The numbered child at `position` of an element, or of `body` for `null`.
 * The children of an element follow it in number order, before the first
 * element whose parent comes before it.
 */
export function childAt(
  map: ElementMapV1,
  parent: number | null,
  position: number,
): number | undefined {
  let count = 0;
  for (let element = (parent ?? -1) + 1; element < map.rows.length; element++) {
    const elementParent = map.rows[element]?.[2] ?? null;
    if (parent !== null && (elementParent === null || elementParent < parent))
      return undefined;
    if (elementParent !== parent) continue;
    if (count === position) return element;
    count++;
  }
  return undefined;
}
