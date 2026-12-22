/**
 * The viewer's matcher of a stored description against a list of a frame's
 * layers, under the
 * [matching rules](../../../../docs/protocol/mokly-element-references.md#matching).
 * The element at the description's path with the same details is an exact
 * match. Otherwise, each layer of the owner region with the same tag gets
 * a score for its details and path. The best score must reach the minimum
 * and lead the next score by the required margin to give a guess.
 */

import type { ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementMatch, ElementRef } from "../host/types.js";

import {
  elementPlaces,
  followPath,
  regionOfOwner,
  type ElementPlaces,
} from "./element_description.js";
import { NO_ENTRY, type FrameLayers } from "./frame_layers.js";

/** The points of each detail of a candidate that equals the description's. */
const DETAIL_POINTS = { id: 2, className: 2, text: 5 } as const;
/** The points of the same path, less one for each different index or level. */
const PATH_POINTS = 2;
/** The score that a guess reaches, and its lead over the next score. */
const MINIMUM = 6;
const LEAD = 2;

/** The element of a description, by its session id, or none. */
export type ElementMatchResult =
  { kind: "unavailable" } | { kind: ElementMatch; element: number };

interface Candidate {
  element: number;
  score: number;
}

const UNAVAILABLE: ElementMatchResult = { kind: "unavailable" };

function index(value: unknown): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readableOwner(owner: unknown): boolean {
  if (owner === null) return true;
  if (typeof owner !== "object" || !("kind" in owner)) return false;
  if (owner.kind === "root") return true;
  return (
    (owner.kind === "instance" || owner.kind === "slot") &&
    "key" in owner &&
    typeof owner.key === "string" &&
    "copy" in owner &&
    index(owner.copy)
  );
}

/**
 * Check that a host's stored reference has an owner and a usable path.
 */
function readable({ owner, path }: Record<"owner" | "path", unknown>): boolean {
  return (
    readableOwner(owner) &&
    Array.isArray(path) &&
    path.length > 0 &&
    path.every(index)
  );
}

function sameDetails(description: ElementRef, layer: ElementLayer): boolean {
  return (
    layer.tag === description.tag &&
    layer.id === description.id &&
    layer.className === description.className &&
    layer.text === description.text
  );
}

function detailPoints(description: ElementRef, layer: ElementLayer): number {
  return (
    (layer.id === description.id ? DETAIL_POINTS.id : 0) +
    (layer.className === description.className ? DETAIL_POINTS.className : 0) +
    (layer.text === description.text ? DETAIL_POINTS.text : 0)
  );
}

/**
 * The candidates of a guess: each layer of the owner region with the
 * description's tag, scored by its details and its path. One pass in tree
 * order scores every path, because a parent comes before its children: each
 * layer carries its parent's count of indexes that differ from the
 * description's path. A count stops at the path points, as a larger count
 * leaves no point either.
 */
function scoreCandidates(
  description: ElementRef,
  layers: FrameLayers,
  places: ElementPlaces,
  owner: number,
): Candidate[] {
  const { path } = description;
  const misses = new Uint8Array(layers.count);
  const candidates: Candidate[] = [];
  for (let position = 0; position < layers.count; position++) {
    if (layers.owners[position] !== owner) continue;
    const depth = places.depth[position]!;
    const top = places.topIndex[position]!;
    const step = top === NO_ENTRY ? places.childIndex[position]! : top;
    const differs = depth <= path.length && path[depth - 1] !== step;
    const missed =
      (top === NO_ENTRY ? misses[layers.parents[position]!]! : 0) +
      (differs ? 1 : 0);
    misses[position] = Math.min(missed, PATH_POINTS);
    const layer = layers.layers[position]!;
    if (layer.tag !== description.tag) continue;
    const differences = Math.abs(depth - path.length) + missed;
    const score =
      detailPoints(description, layer) + Math.max(0, PATH_POINTS - differences);
    candidates.push({ element: layer.element, score });
  }
  return candidates;
}

/** The best candidate, when it reaches the minimum and leads by the lead. */
function decide(candidates: readonly Candidate[]): ElementMatchResult {
  let best: Candidate | undefined;
  let next = -Infinity;
  for (const candidate of candidates) {
    if (!best || candidate.score > best.score) {
      next = best?.score ?? -Infinity;
      best = candidate;
    } else next = Math.max(next, candidate.score);
  }
  return best && best.score >= MINIMUM && best.score - next >= LEAD
    ? { kind: "guess", element: best.element }
    : UNAVAILABLE;
}

/** Find the element of a description in a frame's listed layers. */
export function matchElement(
  description: ElementRef,
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
): ElementMatchResult {
  if (!readable(description)) return UNAVAILABLE;
  const owner = regionOfOwner(ranges, description.owner);
  if (owner === undefined) return UNAVAILABLE;
  const places = elementPlaces(layers);
  const at = followPath(places, owner, description.path);
  const found = at === undefined ? undefined : layers.layers[at];
  if (
    at !== undefined &&
    found &&
    layers.owners[at] === owner &&
    sameDetails(description, found)
  )
    return { kind: "exact", element: found.element };

  return decide(scoreCandidates(description, layers, places, owner));
}
