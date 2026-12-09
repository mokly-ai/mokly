/**
 * The links of a Layers tree with element details. Each row stands under the
 * row of the innermost element, instance region, or slot region that holds
 * it on the page, and the children of each row keep page order:
 * - An element stands under its parent element, unless its owner region
 *   starts inside that parent: it is then a top element of that region and
 *   stands under the region's row.
 * - A region that holds an element stands above its first element: under
 *   the region around it when that region starts inside the first element's
 *   parent, else under that parent.
 * - A region that holds no element stands at the place that the map records
 *   for it: under the region around it when that region holds no element or
 *   starts inside the place's parent, else under that parent, before the
 *   child at the place's position.
 * The root range has no row, so its content stands where the root stands.
 * Rows at one place keep region order. The table of the elements around each
 * region, which `copy_elements.ts` fills in one pass over the elements, and a
 * sort of the region rows, which valid usage caps at 4,096, place every row. A
 * parent row that has not joined yet gives way to the element that holds the
 * row's place, else to the top, so a map that breaks a rule that only the
 * writer checks still gives a finite tree with every row.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import {
  NO_ENTRY,
  regionElements,
  type RegionElements,
} from "./copy_elements.js";
import { LinksBuilder, NO_ROW, type LayersLinks } from "./layers_links.js";

/** Where a region's row stands in page order. */
interface RegionPoint {
  region: number;
  /**
   * The element that the row comes before, or the row count after the last
   * child of its element.
   */
  before: number;
  /** The element that holds the row's place, or `NO_ROW` for `body`. */
  container: number;
}

/** The point of each region row, in page order. */
function regionPoints(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
  elements: RegionElements,
): RegionPoint[] {
  const count = map.rows.length;
  const points: RegionPoint[] = [];
  for (let region = 0; region < ranges.length; region++) {
    if (ranges[region]?.target.kind === "root") continue;
    const place = map.regions[region]?.[2];
    const first = elements.first[region] ?? NO_ENTRY;
    if (place) {
      const container = place[0] ?? NO_ROW;
      // After the last child of its element, the row joins after every child.
      const child = elements.atPlace[region] ?? NO_ENTRY;
      const before = child === NO_ENTRY ? count : child;
      points.push({ region, before, container });
    } else if (first === NO_ENTRY) {
      // A region with neither an element nor a place stands at the end.
      points.push({ region, before: count, container: NO_ROW });
    } else {
      const container = map.rows[first]?.[2] ?? NO_ROW;
      points.push({ region, before: first, container });
    }
  }
  // Region order is tree start order, so it orders the rows before one element.
  return points.sort(
    (left, right) => left.before - right.before || left.region - right.region,
  );
}

/** The links of a frame's tree from its checked map and its usage ranges. */
export function elementLinks(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
): LayersLinks {
  const { regions, rows } = map;
  const count = rows.length;
  const elements = regionElements(map, ranges);
  const points = regionPoints(map, ranges, elements);
  const rowed = new Uint8Array(ranges.length);
  for (const { region } of points) rowed[region] = 1;
  const owner = (element: number) => rows[element]?.[3] ?? NO_ROW;

  const elementParent = (element: number, parent: number) => {
    const region = rows[element]![3];
    return region !== null &&
      rowed[region] === 1 &&
      (parent === NO_ROW || owner(parent) !== region)
      ? count + region
      : parent;
  };
  const regionParent = ({ region, container }: RegionPoint) => {
    const around = elements.parents[region] ?? NO_ENTRY;
    const startsInside =
      around !== NO_ENTRY &&
      rowed[around] === 1 &&
      ((regions[around]?.[2] ?? null) !== null ||
        container === NO_ROW ||
        owner(container) !== around);
    return startsInside ? count + around : container;
  };

  // A region row joins at the first element at or after its point.
  const links = new LinksBuilder(count + ranges.length);
  let next = 0;
  for (let element = 0; element <= count; element++) {
    for (; next < points.length && points[next]!.before <= element; next++) {
      const point = points[next]!;
      links.append(regionParent(point), count + point.region, point.container);
    }
    if (element === count) continue;
    const parent = rows[element]![2] ?? NO_ROW;
    links.append(elementParent(element, parent), element, parent);
  }
  return links.links(count, defaultOpen(links, ranges, count));
}

/**
 * The rows that hold a component row below them, by a pass in reverse join
 * order, in which each row comes before its parent. Component rows
 * themselves stay closed at the default depth.
 */
function defaultOpen(
  links: LinksBuilder,
  ranges: readonly ComponentRangeRecord[],
  count: number,
): Uint8Array {
  const holds = new Uint8Array(count + ranges.length);
  const component = (row: number) =>
    row >= count && ranges[row - count]?.target.kind === "instance";
  for (let at = links.joinedRows - 1; at >= 0; at--) {
    const row = links.order[at]!;
    const parent = links.parent[row]!;
    if (parent !== NO_ROW && (holds[row] || component(row))) holds[parent] = 1;
  }
  for (let region = 0; region < ranges.length; region++)
    if (component(count + region)) holds[count + region] = 0;
  return holds;
}
