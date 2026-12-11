/**
 * The viewer's matcher of a stored description against a list of a frame's
 * layers, under the
 * [matching rules](../../../../docs/protocol/mokly-element-references.md#matching):
 * the element at the description's path with the same details is an exact
 * match, else the best scored layer of the owner region with the
 * description's tag is a guess, when its score reaches the minimum and leads
 * the next score by the lead. A guess that positions can decide needs the
 * boxes of its candidates and of the owner's top elements, so its plan names
 * the session ids to measure and decides once their boxes come.
 */

import type { Box, ElementLayer } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type { ElementMatch, ElementRef } from "../host/types.js";

import {
  elementPlaces,
  followPath,
  placeInOwner,
  regionOfOwner,
  type ElementPlaces,
} from "./element_description.js";
import { NO_ENTRY, type FrameLayers } from "./frame_layers.js";

/** The points of each detail of a candidate that equals the description's. */
const DETAIL_POINTS = { id: 2, className: 2, text: 5 } as const;
/** The points of the same path, less one for each index that differs. */
const PATH_POINTS = 2;
/** The points of a place within 4 pixels on both axes, and 1 within 32. */
const POSITION_POINTS = 2;
const NEAR = 4;
const CLOSE = 32;
/** The score that a guess reaches, and its lead over the next score. */
const MINIMUM = 7;
const LEAD = 2;
/** The most session ids that one guess measures for its positions. */
const MAX_POSITION_ELEMENTS = 64;

/** The boxes of a measured element, by its session id. */
export type BoxesOf = (element: number) => readonly Box[] | undefined;

/** The element of a description, by its session id, or none. */
export type ElementMatchResult =
  { kind: "unavailable" } | { kind: ElementMatch; element: number };

/** A match, or a guess that waits for the boxes of `elements`. */
export type ElementMatchPlan =
  | ElementMatchResult
  | {
      kind: "measure";
      elements: readonly number[];
      decide(boxes: BoxesOf): ElementMatchResult;
    };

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
 * Whether the parts of a description that the matcher reads have their
 * shape. A host passes what it stored, such as a reference of an earlier
 * release, which matches no element.
 */
function readable({
  owner,
  path,
  position,
}: Record<"owner" | "path" | "position", unknown>): boolean {
  return (
    readableOwner(owner) &&
    Array.isArray(path) &&
    path.length > 0 &&
    path.every(index) &&
    (position === null ||
      (typeof position === "object" &&
        "x" in position &&
        "y" in position &&
        Number.isFinite(position.x) &&
        Number.isFinite(position.y)))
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
): { candidates: Candidate[]; best: number } {
  const { path } = description;
  const misses = new Uint8Array(layers.count);
  const candidates: Candidate[] = [];
  let best = -Infinity;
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
    best = Math.max(best, score);
  }
  return { candidates, best };
}

function positionPoints(
  stored: ElementRef["position"],
  place: ElementRef["position"],
): number {
  if (!stored || !place) return 0;
  const distance = Math.max(
    Math.abs(stored.x - place.x),
    Math.abs(stored.y - place.y),
  );
  if (distance <= NEAR) return POSITION_POINTS;
  return distance <= CLOSE ? 1 : 0;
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

/** The plan of a description's match in a list of a frame's layers. */
export function planElementMatch(
  description: ElementRef,
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
): ElementMatchPlan {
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

  const { candidates, best } = scoreCandidates(
    description,
    layers,
    places,
    owner,
  );
  if (best + POSITION_POINTS < MINIMUM) return UNAVAILABLE;
  // A place adds at most its points, so a candidate further below the best
  // than the lead and those points can neither win nor come within the lead.
  const placed = new Set(
    candidates.filter(({ score }) => score > best - LEAD - POSITION_POINTS),
  );
  const stored = description.position;
  if (!stored || (placed.size === 1 && best >= MINIMUM))
    return decide(candidates);
  const tops = (places.tops.get(owner) ?? []).map(
    (top) => layers.layers[top]!.element,
  );
  const elements = [
    ...new Set([...[...placed].map(({ element }) => element), ...tops]),
  ];
  if (elements.length > MAX_POSITION_ELEMENTS) return decide(candidates);
  return {
    kind: "measure",
    elements,
    decide: (boxes) => {
      const ownerBoxes = tops.flatMap((top) => boxes(top) ?? []);
      const place = (element: number) =>
        placeInOwner(boxes(element) ?? [], ownerBoxes);
      return decide(
        candidates.map((candidate) =>
          placed.has(candidate)
            ? {
                element: candidate.element,
                score:
                  candidate.score +
                  positionPoints(stored, place(candidate.element)),
              }
            : candidate,
        ),
      );
    },
  };
}

/** The match of a description, with the boxes that a guess can need. */
export function matchElement(
  description: ElementRef,
  layers: FrameLayers,
  ranges: readonly ComponentRangeRecord[],
  boxes: BoxesOf = () => undefined,
): ElementMatchResult {
  const plan = planElementMatch(description, layers, ranges);
  return plan.kind === "measure" ? plan.decide(boxes) : plan;
}
