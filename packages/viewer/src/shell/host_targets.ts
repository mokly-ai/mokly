/**
 * The one reader of the targets that a host gives back to the viewer: each
 * entry of the `markers` prop, and each description of an element call. A
 * host reads them from its own store, so a value can be any value. The
 * reader gives a checked target with only the fields that the
 * [element](../../../../docs/protocol/mokly-element-references.md#element-reference)
 * and [instance](../../../../docs/protocol/mokly-instances.md) contracts
 * name, or no target, which every feature takes as a missing one.
 */

import { record } from "../components/data.js";
import type {
  ElementOwner,
  ElementRef,
  InstanceRef,
  ViewerMarker,
} from "../host/types.js";

import { isTextDigest } from "./frame_layers.js";

/** A marker without its content. Its bad target is `unavailable`. */
export type MarkerTarget =
  | Omit<Extract<ViewerMarker, { instance: unknown }>, "content">
  | Omit<Extract<ViewerMarker, { element: unknown }>, "content">
  | { id: string; unavailable: true };

/** The targets of one `markers` value, and whether each entry has its own id. */
export interface MarkerTargets {
  list: readonly MarkerTarget[];
  uniqueIds: boolean;
}

type Scope = Omit<InstanceRef, "key">;

function index(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function textOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function readScope(value: Record<string, unknown>): Scope | undefined {
  const { screenPath, stepIndex, viewport, colorScheme } = value;
  if (
    typeof screenPath !== "string" ||
    (stepIndex !== undefined && !index(stepIndex)) ||
    (viewport !== "mobile" && viewport !== "desktop") ||
    (colorScheme !== "light" && colorScheme !== "dark")
  )
    return undefined;
  const scope: Scope = { screenPath, viewport, colorScheme };
  return stepIndex === undefined ? scope : { ...scope, stepIndex };
}

/** The owner region, null outside every region, or undefined for a bad value. */
function readOwner(value: unknown): ElementOwner | null | undefined {
  if (value === null) return null;
  if (!record(value)) return undefined;
  const { kind, key, copy } = value;
  if (kind === "root") return { kind };
  return (kind === "instance" || kind === "slot") &&
    typeof key === "string" &&
    index(copy)
    ? { kind, key, copy }
    : undefined;
}

/** The indexes of a path, a missing entry of a sparse array included. */
function readPath(value: unknown): readonly number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const path = Array.from<unknown>(value);
  return path.length > 0 && path.every(index) ? path : undefined;
}

/** The checked description of a stored value, if it is one. */
export function readElementRef(value: unknown): ElementRef | undefined {
  if (!record(value)) return undefined;
  const scope = readScope(value);
  const owner = readOwner(value["owner"]);
  const path = readPath(value["path"]);
  const { tag, id, className, text } = value;
  if (
    !scope ||
    owner === undefined ||
    !path ||
    typeof tag !== "string" ||
    !textOrNull(id) ||
    !textOrNull(className) ||
    !isTextDigest(text)
  )
    return undefined;
  return { ...scope, owner, path, tag, id, className, text };
}

function readInstanceRef(value: unknown): InstanceRef | undefined {
  if (!record(value)) return undefined;
  const scope = readScope(value);
  const { key } = value;
  return scope && typeof key === "string" ? { ...scope, key } : undefined;
}

/** The id of an entry, or undefined for an entry that has no usable one. */
function markerId(marker: unknown): string | undefined {
  const id = record(marker) ? marker["id"] : undefined;
  return typeof id === "string" ? id : undefined;
}

function readMarker(marker: ViewerMarker): MarkerTarget {
  const id = markerId(marker);
  if (id === undefined) return { id: "", unavailable: true };
  if ("element" in marker) {
    const element = readElementRef(marker.element);
    return element ? { id, element } : { id, unavailable: true };
  }
  const instance = readInstanceRef(marker.instance);
  return instance ? { id, instance } : { id, unavailable: true };
}

/**
 * Read a `markers` value. An entry without a text id repeats no id, and its
 * state has an empty one.
 */
export function readMarkerTargets(
  markers: readonly ViewerMarker[],
): MarkerTargets {
  const ids = markers.map(markerId).filter((id) => id !== undefined);
  return {
    list: markers.map(readMarker),
    uniqueIds: new Set(ids).size === ids.length,
  };
}
