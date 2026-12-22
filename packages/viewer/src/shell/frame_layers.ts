/**
 * A frame's element layers as the viewer reads them: one table that one pass
 * over a list of the frame's
 * [element layers](../../../../docs/protocol/mokly-frame-elements.md#element-layers)
 * fills. A layer's place in the list, its position, indexes the table in tree
 * order, so the Layers tree and the copy rules walk the page in one pass. A
 * session id names the element everywhere else: in the frame's events and
 * requests, in the canvas selection, and in a host's references. The table
 * checks the rules of the wire that the viewer relies on, so a list that
 * breaks one gives no table, as a list that rejects gives none.
 */

import type { ElementLayer, ElementLayers } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import { rangeIndex } from "./holding_component.js";

/** The entry of a position or a region that has none. */
export const NO_ENTRY = -1;

const MAX_LAYERS = 1_000_000;
const MAX_PLACES = 4096;
const NAMESPACES: ReadonlySet<string> = new Set([
  "html",
  "svg",
  "mathml",
  "other",
]);

/**
 * The place of a region that holds no layer: the position of its parent
 * layer, or null for `body`, and the number of that parent's children with a
 * layer before the region.
 */
export type LayerPlace = readonly [parent: number | null, position: number];

/** The layers of one list of a frame, by position in tree order. */
export interface FrameLayers {
  /** The number of layers. */
  count: number;
  /** The layers in tree order. */
  layers: readonly ElementLayer[];
  /** The position of each layer, by its session id. */
  positions: ReadonlyMap<number, number>;
  /** The position of each layer's parent, or `NO_ENTRY` for a child of `body`. */
  parents: Int32Array;
  /** The index of each layer's owner region, or `NO_ENTRY` outside every region. */
  owners: Int32Array;
  /** The place of each region that holds no layer, by region index. */
  places: readonly (LayerPlace | undefined)[];
}

/** A string of at most 1,024 code points, and not empty unless `empty`. */
function layerText(value: unknown, empty: boolean): value is string {
  return (
    typeof value === "string" &&
    (empty || value !== "") &&
    (value.length <= 1024 ||
      (value.length <= 2048 && [...value].length <= 1024))
  );
}

/** Whether a value can be an own-text digest: an unsigned 32-bit integer. */
export function isTextDigest(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 0xffffffff
  );
}

function validLayer(layer: ElementLayer): boolean {
  return (
    Number.isSafeInteger(layer.element) &&
    layer.element > 0 &&
    layerText(layer.tag, false) &&
    NAMESPACES.has(layer.namespace) &&
    (layer.id === null || layerText(layer.id, true)) &&
    (layer.className === null || layerText(layer.className, true)) &&
    isTextDigest(layer.text)
  );
}

/** The index of a region id `r-n` that names a range, else undefined. */
function regionOf(region: unknown, ranges: number): number | undefined {
  const index = typeof region === "string" ? rangeIndex(region) : undefined;
  return index !== undefined && index < ranges ? index : undefined;
}

/** The position of a parent: `NO_ENTRY` for null, else an earlier layer's. */
function parentOf(
  parent: number | null,
  positions: ReadonlyMap<number, number>,
): number | undefined {
  return parent === null ? NO_ENTRY : positions.get(parent);
}

/**
 * The table of a list of a frame's layers, against the ranges of the usage
 * that the frame listed them for, or none for a list that breaks a rule of
 * the wire: a limit, a field, a session id that is not unique, a parent that
 * is not an earlier layer, a region that the usage does not name, or a place
 * that is not valid.
 */
export function frameLayers(
  { layers, places }: ElementLayers,
  ranges: readonly ComponentRangeRecord[],
): FrameLayers | undefined {
  const count = layers.length;
  if (count > MAX_LAYERS || places.length > MAX_PLACES) return undefined;
  const positions = new Map<number, number>();
  const parents = new Int32Array(count);
  const owners = new Int32Array(count);
  // The children with a layer of each parent position, and of `body` first.
  const children = new Int32Array(count + 1);
  const owned = new Uint8Array(ranges.length);
  for (let position = 0; position < count; position++) {
    const layer = layers[position]!;
    const parent = parentOf(layer.parent, positions);
    const owner =
      layer.region === null ? NO_ENTRY : regionOf(layer.region, ranges.length);
    if (
      !validLayer(layer) ||
      positions.has(layer.element) ||
      parent === undefined ||
      owner === undefined
    )
      return undefined;
    positions.set(layer.element, position);
    parents[position] = parent;
    owners[position] = owner;
    children[parent + 1] = children[parent + 1]! + 1;
    if (owner !== NO_ENTRY) owned[owner] = 1;
  }
  const placed: (LayerPlace | undefined)[] = Array.from(
    ranges,
    () => undefined,
  );
  for (const { region, parent, position } of places) {
    const index = regionOf(region, ranges.length);
    const holder = parentOf(parent, positions);
    if (
      index === undefined ||
      owned[index] === 1 ||
      placed[index] ||
      holder === undefined ||
      !Number.isInteger(position) ||
      position < 0 ||
      position > children[holder + 1]!
    )
      return undefined;
    placed[index] = [holder === NO_ENTRY ? null : holder, position];
  }
  return { count, layers, positions, parents, owners, places: placed };
}

/** The layer of a session id, if the list holds it. */
export function layerOf(
  layers: FrameLayers,
  element: number,
): ElementLayer | undefined {
  const position = layers.positions.get(element);
  return position === undefined ? undefined : layers.layers[position];
}

/**
 * The owner region index of the element with a session id, or undefined
 * outside every region and for an element that the list does not hold.
 */
export function ownerRegion(
  layers: FrameLayers,
  element: number,
): number | undefined {
  const position = layers.positions.get(element);
  const owner = position === undefined ? NO_ENTRY : layers.owners[position];
  return owner === undefined || owner === NO_ENTRY ? undefined : owner;
}

/** The classes of a layer's `class`, in their order. */
export function layerClasses(layer: ElementLayer): readonly string[] {
  return layer.className?.match(/[^\t\n\f\r ]+/g) ?? [];
}

/** A layer's name: its tag, and its first class after a dot. */
export function layerName(layer: ElementLayer): string {
  const [firstClass] = layerClasses(layer);
  return firstClass ? `${layer.tag}.${firstClass}` : layer.tag;
}
