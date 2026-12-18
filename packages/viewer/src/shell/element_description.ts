/**
 * The parts of an element description that a frame's layers give,
 * under the
 * [element references contract](../../../../docs/protocol/mokly-element-references.md#element-reference):
 * the owner region with its copy, the path from the owner's top elements,
 * and the layer's details. One pass over the layers fills a table with each
 * layer's sibling index, its path length, and the top elements of each
 * owner. The table lets the viewer build and follow a path directly.
 */

import type { ComponentRangeRecord, ComponentRangeTarget } from "@mokly/model";

import type { ElementOwner, ElementRef } from "../host/types.js";

import { NO_ENTRY, type FrameLayers } from "./frame_layers.js";

/** The fields of a description that the layers give. */
export type LayerDescription = Pick<
  ElementRef,
  "owner" | "path" | "tag" | "id" | "className" | "text"
>;

/**
 * A copy of a host's description with only the fields that the contract
 * names, the owner's included, so that a field that a host keeps in a
 * stored description changes no result. A value of another type stays as
 * it is, and the matcher finds no element for it. A description that is
 * not an object, such as null, gives a copy without values, which names no
 * frame.
 */
export function namedDescription(reference: ElementRef): ElementRef {
  // A stored description can hold any value, so each read accepts null.
  // `satisfies` fails to compile when the type gains a field that this copy
  // does not name.
  const named = {
    screenPath: reference?.screenPath,
    stepIndex: reference?.stepIndex,
    viewport: reference?.viewport,
    colorScheme: reference?.colorScheme,
    owner: namedOwner(reference?.owner),
    path: reference?.path,
    tag: reference?.tag,
    id: reference?.id,
    className: reference?.className,
    text: reference?.text,
  } satisfies Record<keyof ElementRef, unknown>;
  const { stepIndex, ...always } = named;
  return stepIndex === undefined ? always : { ...always, stepIndex };
}

function namedOwner(owner: ElementOwner | null): ElementOwner | null {
  // A stored owner can hold any value.
  if (typeof owner !== "object" || owner === null) return owner;
  return owner.kind === "root"
    ? { kind: "root" }
    : { kind: owner.kind, key: owner.key, copy: owner.copy };
}

/** Where each layer stands among its siblings and in its owner region. */
export interface ElementPlaces {
  /** Each layer's index among the layers with its parent, or with `body`. */
  childIndex: Int32Array;
  /** Each layer's index among its owner's top elements, or `NO_ENTRY`. */
  topIndex: Int32Array;
  /** Each layer's path length: 1 for a top element, else its parent's plus 1. */
  depth: Int32Array;
  /** The top elements of each owner region index, and `NO_ENTRY` outside. */
  tops: ReadonlyMap<number, readonly number[]>;
  /** The offset in `children` of each parent's first child, `body` first. */
  childStart: Int32Array;
  /** The children of each parent in tree order, parent after parent. */
  children: Int32Array;
}

const tables = new WeakMap<FrameLayers, ElementPlaces>();

/** The places of a list's layers, which one pass fills once a list. */
export function elementPlaces(layers: FrameLayers): ElementPlaces {
  const known = tables.get(layers);
  if (known) return known;
  const { count, owners, parents } = layers;
  const childIndex = new Int32Array(count);
  const topIndex = new Int32Array(count).fill(NO_ENTRY);
  const depth = new Int32Array(count).fill(1);
  const childCount = new Int32Array(count + 1);
  const tops = new Map<number, number[]>();
  for (let element = 0; element < count; element++) {
    const parent = parents[element]!;
    const owner = owners[element]!;
    const index = childCount[parent + 1]!;
    childIndex[element] = index;
    childCount[parent + 1] = index + 1;
    // A top element's parent has another owner, or it is a child of `body`.
    if (parent !== NO_ENTRY && owners[parent] === owner) {
      depth[element] = depth[parent]! + 1;
      continue;
    }
    let list = tops.get(owner);
    if (!list) {
      list = [];
      tops.set(owner, list);
    }
    topIndex[element] = list.length;
    list.push(element);
  }
  const childStart = new Int32Array(count + 2);
  for (let parent = 0; parent <= count; parent++)
    childStart[parent + 1] = childStart[parent]! + childCount[parent]!;
  const children = new Int32Array(count);
  for (let element = 0; element < count; element++)
    children[childStart[parents[element]! + 1]! + childIndex[element]!] =
      element;
  const places = { childIndex, topIndex, depth, tops, childStart, children };
  tables.set(layers, places);
  return places;
}

/**
 * The path down to a layer. It starts with the index among the owner's top
 * elements. Each step gives the index of the next child.
 */
function elementPath(
  layers: FrameLayers,
  places: ElementPlaces,
  position: number,
): number[] {
  const path: number[] = [];
  let element = position;
  // Only a top element has a parent of another owner, so the walk stops.
  while (places.topIndex[element] === NO_ENTRY) {
    path.push(places.childIndex[element]!);
    element = layers.parents[element]!;
  }
  path.push(places.topIndex[element]!);
  return path.reverse();
}

/** The layer at the end of `path` from an owner's top elements, if any. */
export function followPath(
  places: ElementPlaces,
  owner: number,
  path: readonly number[],
): number | undefined {
  let element = places.tops.get(owner)?.[path[0]!];
  for (let step = 1; step < path.length && element !== undefined; step++) {
    const start = places.childStart[element + 1]!;
    const index = path[step]!;
    element =
      index < places.childStart[element + 2]! - start
        ? places.children[start + index]
        : undefined;
  }
  return element;
}

function regionKey(target: ComponentRangeTarget): string | undefined {
  if (target.kind === "instance") return target.instanceKey;
  return target.kind === "slot" ? target.slotKey : undefined;
}

/** The owner of a region index, or null for `NO_ENTRY`, outside every region. */
function regionOwner(
  ranges: readonly ComponentRangeRecord[],
  region: number,
): ElementOwner | null {
  const target = ranges[region]?.target;
  if (!target) return null;
  if (target.kind === "root") return { kind: "root" };
  const key = target.kind === "instance" ? target.instanceKey : target.slotKey;
  let copy = 0;
  for (let index = 0; index < region; index++) {
    const other = ranges[index]!.target;
    if (other.kind === target.kind && regionKey(other) === key) copy++;
  }
  return { kind: target.kind, key, copy };
}

/**
 * The region index of an owner: `NO_ENTRY` for null, the root range for the
 * root, else the range of the owner's kind and key at the place `copy`, or
 * undefined when the ranges have no such region.
 */
export function regionOfOwner(
  ranges: readonly ComponentRangeRecord[],
  owner: ElementOwner | null,
): number | undefined {
  if (owner === null) return NO_ENTRY;
  let copy = 0;
  for (let index = 0; index < ranges.length; index++) {
    const target = ranges[index]!.target;
    if (target.kind !== owner.kind) continue;
    if (owner.kind === "root") return index;
    if (regionKey(target) !== owner.key) continue;
    if (copy === owner.copy) return index;
    copy++;
  }
  return undefined;
}

/**
 * The fields that the layers give of the element with a session id, if the
 * list holds it.
 */
export function describeLayer(
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
  element: number,
): LayerDescription | undefined {
  const position = layers.positions.get(element);
  const layer = position === undefined ? undefined : layers.layers[position];
  if (position === undefined || !layer) return undefined;
  return {
    owner: regionOwner(ranges, layers.owners[position]!),
    path: elementPath(layers, elementPlaces(layers), position),
    tag: layer.tag,
    id: layer.id,
    className: layer.className,
    text: layer.text,
  };
}
