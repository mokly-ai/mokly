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
 * Rows at one place keep region order. One pass over the elements and a sort
 * of the region rows, which valid usage caps at 4,096, place every row.
 */

import type { ComponentRangeRecord, ElementMapV1 } from "@mokly/model";

import { parentRange } from "./holding_component.js";
import { LinksBuilder, NO_ROW, type LayersLinks } from "./layers_links.js";

/** Where a region's row stands in page order. */
interface RegionPoint {
  region: number;
  /** The element that the row comes before, or the row count at the end. */
  before: number;
  /** The element that holds the row's place, or `NO_ROW` for `body`. */
  container: number;
}

/** The key of the place of a region: its parent element and its position. */
function placeKey(parent: number, position: number, count: number): number {
  return (parent + 1) * (count + 1) + position;
}

/** What one pass over the elements learns for the rows of the regions. */
function elementFacts(map: ElementMapV1, regionParents: Int32Array) {
  const count = map.rows.length;
  const first = new Int32Array(map.regions.length).fill(NO_ROW);
  const wanted = new Set<number>();
  const placeParents = new Uint8Array(count + 1);
  for (const [, , place] of map.regions) {
    if (!place) continue;
    placeParents[(place[0] ?? NO_ROW) + 1] = 1;
    wanted.add(placeKey(place[0] ?? NO_ROW, place[1], count));
  }
  const children = wanted.size ? new Int32Array(count + 1) : undefined;
  const childAt = new Map<number, number>();
  const end = new Map<number, number>();
  const open: number[] = [];
  for (let element = 0; element < count; element++) {
    const [, , parentElement, owner] = map.rows[element]!;
    const parent = parentElement ?? NO_ROW;
    while (open.length > 0 && open.at(-1) !== parent) {
      const closed = open.pop()!;
      if (placeParents[closed + 1]) end.set(closed, element);
    }
    open.push(element);
    if (children && placeParents[parent + 1]) {
      const position = children[parent + 1]!;
      children[parent + 1] = position + 1;
      const key = placeKey(parent, position, count);
      if (wanted.has(key)) childAt.set(key, element);
    }
    let region = owner ?? NO_ROW;
    while (region !== NO_ROW && first[region] === NO_ROW) {
      first[region] = element;
      region = regionParents[region] ?? NO_ROW;
    }
  }
  for (const closed of open)
    if (placeParents[closed + 1]) end.set(closed, count);
  return { first, childAt, end };
}

/** The point of each region row, in page order. */
function regionPoints(
  map: ElementMapV1,
  ranges: readonly ComponentRangeRecord[],
  facts: ReturnType<typeof elementFacts>,
): RegionPoint[] {
  const count = map.rows.length;
  const points: RegionPoint[] = [];
  for (let region = 0; region < ranges.length; region++) {
    if (ranges[region]?.target.kind === "root") continue;
    const place = map.regions[region]?.[2];
    const first = facts.first[region] ?? NO_ROW;
    if (place) {
      const container = place[0] ?? NO_ROW;
      const before =
        facts.childAt.get(placeKey(container, place[1], count)) ??
        facts.end.get(container) ??
        count;
      points.push({ region, before, container });
    } else if (first === NO_ROW) {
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
  const regionParents = Int32Array.from(
    ranges,
    (_, index) => parentRange(ranges, index) ?? NO_ROW,
  );
  const points = regionPoints(map, ranges, elementFacts(map, regionParents));
  const rank = new Int32Array(ranges.length).fill(NO_ROW);
  const before = new Int32Array(ranges.length).fill(count + 1);
  points.forEach((point, index) => {
    rank[point.region] = index;
    before[point.region] = point.before;
  });
  const owner = (element: number) => rows[element]?.[3] ?? NO_ROW;
  const hasRow = (region: number) =>
    rank[region] !== undefined && rank[region] !== NO_ROW;

  // Each parent row comes earlier in page order, so the links always form a
  // tree, also for a map that breaks a rule that only the writer checks.
  const elementParent = (element: number) => {
    const [, , parentElement, region] = rows[element]!;
    const parent = parentElement ?? NO_ROW;
    return region !== null &&
      hasRow(region) &&
      before[region]! <= element &&
      (parent === NO_ROW || owner(parent) !== region)
      ? count + region
      : parent;
  };
  const regionParent = ({ region, container }: RegionPoint) => {
    const around = regionParents[region]!;
    const startsInside =
      around !== NO_ROW &&
      hasRow(around) &&
      ((regions[around]?.[2] ?? null) !== null ||
        container === NO_ROW ||
        owner(container) !== around);
    return startsInside && rank[around]! < rank[region]!
      ? count + around
      : container;
  };

  const links = new LinksBuilder(count + ranges.length);
  let next = 0;
  for (let element = 0; element <= count; element++) {
    for (; next < points.length && points[next]!.before === element; next++)
      links.append(regionParent(points[next]!), count + points[next]!.region);
    if (element < count) links.append(elementParent(element), element);
  }
  return links.links(count, defaultOpen(links, ranges, points, count));
}

/**
 * The rows that hold a component row below them, by a pass in reverse page
 * order, in which each row comes after its children. Component rows
 * themselves stay closed at the default depth.
 */
function defaultOpen(
  links: LinksBuilder,
  ranges: readonly ComponentRangeRecord[],
  points: readonly RegionPoint[],
  count: number,
): Uint8Array {
  const holds = new Uint8Array(count + ranges.length);
  const component = (row: number) =>
    row >= count && ranges[row - count]?.target.kind === "instance";
  const raise = (row: number) => {
    const parent = links.parent[row]!;
    if (parent !== NO_ROW && (holds[row] || component(row))) holds[parent] = 1;
  };
  let back = points.length - 1;
  for (let element = count; element >= 0; element--) {
    if (element < count) raise(element);
    for (; back >= 0 && points[back]!.before === element; back--)
      raise(count + points[back]!.region);
  }
  for (const { region } of points)
    if (component(count + region)) holds[count + region] = 0;
  return holds;
}
