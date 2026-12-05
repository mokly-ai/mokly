import { isSafeRepositoryPath } from "@mokly/model";
import type { ElementMapV1, ElementRegion } from "@mokly/model";

import type { ElementMapWire } from "./element_map_wire.js";

const MAX_ELEMENT_ROWS = 1_000_000;
const FNV1A_OFFSET_BASIS = 2166136261;
const FNV1A_PRIME = 16777619;
const encoder = new TextEncoder();

export type ElementMapContentRule =
  | "shape"
  | "rows"
  | "count"
  | "checksum"
  | "reference"
  | "parent"
  | "region"
  | "owner"
  | "place"
  | "path";

export class ElementMapContentError extends Error {
  constructor(readonly rule: ElementMapContentRule) {
    super(rule);
  }
}

/** Check relationships in the same order as the Rust map reader. */
export function checkElementMapContent(
  map: ElementMapWire,
): asserts map is ElementMapV1 {
  if (map.rows.length > MAX_ELEMENT_ROWS)
    throw new ElementMapContentError("rows");
  if (map.count !== map.rows.length) throw new ElementMapContentError("count");
  if (!map.regions.every(validRegion))
    throw new ElementMapContentError("region");
  checkRows(map);
  checkPlaces(map);
}

function validRegion([kind, key]: ElementRegion, index: number): boolean {
  if (kind === "root") return index === 0 && key === null;
  return key !== null && /^[0-9a-f]{64}$/.test(key);
}

function checkRows({
  rows,
  regions,
  strings,
  tagChecksum,
}: ElementMapWire): void {
  let checksum = FNV1A_OFFSET_BASIS;
  const openElements: number[] = [];
  const checkedPaths = new Set<number>();
  const tagDigests = new Map<number, number>();
  const stringDigests = new Map<string, number>();

  for (const [number, row] of rows.entries()) {
    const [tag, namespace, parent, region, id, className, source] = row;
    if (
      namespace > 2 ||
      (source !== null && (source[1] === 0 || source[2] === 0))
    )
      throw new ElementMapContentError("shape");

    const tagName = strings[tag];
    const path = source?.[0];
    if (
      tagName === undefined ||
      (id !== null && id >= strings.length) ||
      (className !== null && className >= strings.length) ||
      (path !== undefined && path >= strings.length) ||
      (region !== null && region >= regions.length)
    )
      throw new ElementMapContentError("reference");

    if (parent === null) {
      openElements.length = 0;
    } else {
      while (openElements.length > 0 && openElements.at(-1) !== parent)
        openElements.pop();
      if (openElements.length === 0) throw new ElementMapContentError("parent");
      const parentOwner = rows[parent]?.[3] ?? null;
      if (parentOwner !== null && (region === null || region < parentOwner))
        throw new ElementMapContentError("owner");
    }
    openElements.push(number);

    if (path !== undefined && !checkedPaths.has(path)) {
      if (!isSafeRepositoryPath(strings[path]))
        throw new ElementMapContentError("path");
      checkedPaths.add(path);
    }
    let digest = tagDigests.get(tag);
    if (digest === undefined) {
      digest = stringDigests.get(tagName);
      if (digest === undefined) {
        digest = tagDigest(tagName);
        stringDigests.set(tagName, digest);
      }
      tagDigests.set(tag, digest);
    }
    checksum = extendTagChecksum(checksum, digest);
  }
  if (checksum !== tagChecksum) throw new ElementMapContentError("checksum");
}

function checkPlaces({ count, regions, rows }: ElementMapWire): void {
  if (!regions.some(([, , place]) => place !== null)) return;
  const childCounts = new Uint32Array(count);
  let bodyChildren = 0;
  for (const [, , parent, region] of rows) {
    if (parent === null) bodyChildren++;
    else childCounts[parent] = (childCounts[parent] ?? 0) + 1;
    if (region !== null && regions[region]?.[2])
      throw new ElementMapContentError("place");
  }
  for (const [, , place] of regions) {
    if (place === null) continue;
    const [parent, position] = place;
    const children = parent === null ? bodyChildren : childCounts[parent];
    if (children === undefined || position > children)
      throw new ElementMapContentError("place");
  }
}

function extendHash(hash: number, byte: number): number {
  return Math.imul(hash ^ byte, FNV1A_PRIME) >>> 0;
}

function tagDigest(tag: string): number {
  let hash = FNV1A_OFFSET_BASIS;
  for (const byte of encoder.encode(tag)) hash = extendHash(hash, byte);
  return hash;
}

function extendTagChecksum(hash: number, digest: number): number {
  for (let shift = 0; shift < 32; shift += 8)
    hash = extendHash(hash, (digest >>> shift) & 0xff);
  return hash;
}
