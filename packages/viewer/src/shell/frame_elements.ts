/**
 * The elements of one canvas frame: the number of the live element, under
 * `nextFrameGeneration`, and the number that the frame's standby holds, under
 * the [standby contract](../../../../docs/protocol/mokly-shell-standby.md).
 * The live element and the standby's element are keyed by their numbers, so
 * an element keeps its place and its page while its number stays. At a
 * switch to the screen whose page the standby loads, the live number becomes
 * the standby's number, so the standby's element becomes the live element
 * with no reload. Each other new element takes a number above every number
 * that the frame gave, so no new element takes the place of a standby.
 */

import { useRef } from "react";

import {
  nextFrameGeneration,
  type FrameGeneration,
} from "./frame_source_hook.js";
import {
  newFrameStandby,
  standbyUsable,
  type FrameStandby,
  type FrameStandbyTarget,
} from "./frame_standby_record.js";

/** The elements of a frame, as the last render left them. */
export interface FrameElements {
  frame: FrameGeneration;
  /** The highest number that the frame gave to an element. */
  issued: number;
  /** The frame registry of the elements: another one replaces each element. */
  owner: object | undefined;
  standby: FrameStandby | undefined;
  /**
   * The `detailId` with which the standby that the live element took
   * loaded, until the document key of its view is known.
   */
  check: { detailId: string | undefined } | undefined;
}

/** What the next elements of a frame are decided from. */
export interface FrameElementsInput {
  source: string | undefined;
  documentKey: string | undefined;
  owner: object | undefined;
  /** The screen whose page the frame loads. */
  page: string | undefined;
  /** The standby that the frame should load now, if any. */
  target: FrameStandbyTarget | undefined;
  /** The `detailId` of the family of `page` in the index. */
  family: string | undefined;
}

/** The first elements of a frame. */
export function firstFrameElements(input: FrameElementsInput): FrameElements {
  return {
    frame: {
      source: input.source,
      documentKey: input.documentKey,
      ...(input.page === undefined ? {} : { page: input.page }),
      generation: 0,
    },
    issued: 0,
    owner: input.owner,
    standby: undefined,
    check: undefined,
  };
}

/**
 * The elements of the next render. A standby stays while the frame's
 * page is the standby's page, such as while a deployment check holds the
 * frame after the click, and while the target names it. A switch to the
 * standby's page takes its number while the standby can still be taken. A
 * live number of a standby that the live element cannot take, such as one
 * that failed, gives way to a new number. When the document key of a taken
 * standby's view becomes known and the family's `detailId` is not the one
 * with which the standby loaded, the frame loads its page again.
 */
export function nextFrameElements(
  state: FrameElements,
  input: FrameElementsInput,
): FrameElements {
  let issued = state.issued;
  const fresh = () => (issued += 1);
  const next = nextFrameGeneration(
    state.frame,
    input.source,
    input.documentKey,
    input.page,
  );
  const replaced = state.owner !== input.owner;
  const held = replaced ? undefined : state.standby;
  const kept =
    held &&
    ((input.page === held.page && !held.claimed) ||
      (input.target?.key === held.key &&
        input.target.source === held.source &&
        standbyUsable(held)))
      ? held
      : undefined;
  const takes = (standby: FrameStandby | undefined) =>
    standby !== undefined &&
    standbyUsable(standby) &&
    input.page === standby.page &&
    (input.source === undefined || input.source === standby.source);
  let generation = next.generation;
  let check = state.check;
  if (replaced || generation !== state.frame.generation) {
    if (!replaced && takes(kept)) {
      generation = kept!.generation;
      check = { detailId: kept!.detailId };
    } else {
      generation = fresh();
      check = undefined;
    }
  } else if (
    held &&
    !held.claimed &&
    generation === held.generation &&
    !takes(kept)
  ) {
    generation = fresh();
    check = undefined;
  } else if (check && input.documentKey !== undefined) {
    if (input.family !== check.detailId) generation = fresh();
    check = undefined;
  }
  // A standby that failed starts no new one for the same target.
  const failed =
    held !== undefined &&
    held.key === input.target?.key &&
    !standbyUsable(held);
  const standby =
    kept ??
    (input.target && !failed
      ? newFrameStandby(input.target, fresh())
      : undefined);
  return {
    frame: { ...next, generation },
    issued,
    owner: input.owner,
    standby,
    check,
  };
}

/**
 * The elements of one mounted canvas frame, under `nextFrameElements`: the
 * number of its live element, and its standby with the number of its
 * element.
 */
export function useFrameElements(input: FrameElementsInput): {
  generation: number;
  standby: FrameStandby | undefined;
} {
  const state = useRef<FrameElements | undefined>(undefined);
  const current = nextFrameElements(
    state.current ?? firstFrameElements(input),
    input,
  );
  state.current = current;
  return { generation: current.frame.generation, standby: current.standby };
}
