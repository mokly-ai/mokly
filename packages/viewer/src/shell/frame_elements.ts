/**
 * The elements of one canvas frame: the live element, the picture of an
 * earlier page, and the standby, each a record of `frame_standby_record.ts`
 * with the state of its current load. Each element is keyed by its number,
 * so it keeps its place and its page while its number stays.
 *
 * At a switch to another screen, the new page loads in a new element, and
 * the old element stays over it as a picture under the
 * [loading rule](../../../../docs/protocol/mokly-shell-device-chrome.md#canvas-frames),
 * if the reader saw its page: it painted with the `src` that it opened
 * with, in a frame that the canvas showed. Else the earlier picture stays. The picture goes
 * once the live page has painted, and at once when the live page fails or
 * the canvas leaves the frame out. A new element of the same page keeps the
 * picture, and a load of the shown page with no switch keeps none.
 *
 * A switch to the page of the standby, under the
 * [standby contract](../../../../docs/protocol/mokly-shell-standby.md),
 * gives the live element the standby's number and record, so the standby's
 * element becomes the live element with no reload, and its paint goes with
 * it. Each other new element takes a number above every number that the
 * frame gave. A frame holds at most two documents: while a picture lies over
 * a page that loads, the frame starts no standby, and a standby that the
 * switch did not take goes. A standby that failed ends in this frame only,
 * and the frame starts no new one for its key.
 */

import { useEffect, useReducer, useRef } from "react";

import type { ShellFrameStatus } from "./frame_session_usage.js";
import {
  nextFrameGeneration,
  type FrameGeneration,
} from "./frame_source_hook.js";
import {
  newFrameElement,
  newFrameStandby,
  shownElement,
  standbyUsable,
  type FrameElement,
  type FramePicture,
  type FrameStandby,
  type FrameStandbyTarget,
} from "./frame_standby_record.js";

/** The elements of a frame, as the last render left them. */
interface FrameElements {
  /** Whether the canvas left the frame out. */
  away: boolean;
  frame: FrameGeneration;
  /** The highest number that the frame gave to an element. */
  issued: number;
  /** The frame registry of the elements: another one replaces each element. */
  owner: object | undefined;
  live: FrameElement;
  picture: FramePicture | undefined;
  standby: FrameStandby | undefined;
  /** The key of the frame's standby that failed: the frame loads it no more. */
  failed: string | undefined;
  /**
   * The `detailId` with which the standby that the live element took
   * loaded, until the document key of its view is known.
   */
  check: { detailId: string | undefined } | undefined;
}

/** What the next elements of a frame are decided from. */
export interface FrameElementsInput {
  /** Whether the canvas leaves the frame out. */
  away: boolean;
  source: string | undefined;
  /** The source that the route wants, also while a check holds the frame. */
  wanted: string | undefined;
  documentKey: string | undefined;
  owner: object | undefined;
  /** The screen whose page the frame loads. */
  page: string | undefined;
  /** Whether a deployment check found another deployment. */
  refused: boolean;
  /** The standby that the frame should load now, if any. */
  target: FrameStandbyTarget | undefined;
  /** The `detailId` of the family of `page` in the index. */
  family: string | undefined;
}

/** The first elements of a frame. */
function firstFrameElements(input: FrameElementsInput): FrameElements {
  return {
    away: input.away,
    frame: {
      source: input.source,
      documentKey: input.documentKey,
      ...(input.page === undefined ? {} : { page: input.page }),
      generation: 0,
    },
    issued: 0,
    owner: input.owner,
    live: newFrameElement(0, input.page),
    picture: undefined,
    standby: undefined,
    failed: undefined,
    check: undefined,
  };
}

/**
 * The picture of the next render, from the live element that goes: that
 * element only when the reader saw its page.
 */
function nextPicture(
  state: FrameElements,
  live: FrameElement,
  input: FrameElementsInput,
): FramePicture | undefined {
  const old = state.live;
  let picture = state.picture;
  if (live !== old) {
    const switched =
      old.page !== undefined &&
      input.page !== undefined &&
      old.page !== input.page;
    const samePage = old.page !== undefined && old.page === input.page;
    picture = switched
      ? shownElement(old)
        ? old
        : state.picture
      : samePage
        ? state.picture
        : undefined;
  }
  const shown = input.source !== undefined;
  return input.away ||
    live.state === "failed" ||
    (shown && live.state === "painted")
    ? undefined
    : picture;
}

/**
 * The elements of the next render. The reader saw a live page that has
 * painted when the last render showed the frame with no picture over it. A standby stays while the frame's page
 * is the standby's page, such as while a deployment check holds the frame,
 * and while the target names it. A check that finds another deployment ends
 * a standby that no session took. A switch to the standby's page and source
 * takes its number while the standby can still be taken. A live number of a
 * standby that the live element cannot take gives way to a new number. When
 * the document key of a taken standby's view becomes known and the family's
 * `detailId` is not the one with which the standby loaded, the frame loads
 * its page again.
 */
function nextFrameElements(
  state: FrameElements,
  input: FrameElementsInput,
): FrameElements {
  if (!state.away && !state.picture && state.live.state === "painted")
    state.live.seen = true;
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
    standbyUsable(held) &&
    !(input.refused && !held.adopted) &&
    ((input.page === held.page && !held.claimed) ||
      (input.target?.key === held.key && input.target.source === held.source))
      ? held
      : undefined;
  const takes = (standby: FrameStandby | undefined): standby is FrameStandby =>
    standby !== undefined &&
    standbyUsable(standby) &&
    input.page === standby.page &&
    input.wanted === standby.source;
  let generation = next.generation;
  let check = state.check;
  let live = state.live;
  const renew = () => {
    generation = fresh();
    check = undefined;
    live = newFrameElement(generation, input.page);
  };
  if (replaced || generation !== state.frame.generation) {
    if (!replaced && takes(kept)) {
      generation = kept.generation;
      check = { detailId: kept.detailId };
      live = kept;
    } else renew();
  } else if (
    held &&
    !held.claimed &&
    generation === held.generation &&
    !takes(kept)
  )
    renew();
  else if (check && input.documentKey !== undefined) {
    const detailId = check.detailId;
    check = undefined;
    if (input.family !== detailId) renew();
  }
  if (live === state.live && live !== held && live.page !== input.page)
    live.page = input.page;
  const picture = nextPicture(state, live, input);
  // A standby that failed ends in its frame only, and the frame starts no
  // new one for its key.
  const failed = held?.state === "failed" ? held.key : state.failed;
  // A route load goes before an intent: no third document.
  const room = !picture || kept?.generation === generation;
  const standby = !room
    ? undefined
    : (kept ??
      (input.target && input.target.key !== failed
        ? newFrameStandby(input.target, fresh())
        : undefined));
  return {
    away: input.away,
    frame: { ...next, generation },
    issued,
    owner: input.owner,
    live,
    picture,
    standby,
    failed,
    check,
  };
}

/**
 * The elements of one mounted canvas frame, under `nextFrameElements`.
 * `changed` renders the frame again after a change of a load's state.
 */
export function useFrameElements(input: FrameElementsInput): {
  changed: () => void;
  generation: number;
  live: FrameElement;
  picture: FramePicture | undefined;
  standby: FrameStandby | undefined;
} {
  const [, changed] = useReducer((value: number) => value + 1, 0);
  const state = useRef<FrameElements | undefined>(undefined);
  const current = nextFrameElements(
    state.current ?? firstFrameElements(input),
    input,
  );
  state.current = current;
  return {
    changed,
    generation: current.frame.generation,
    live: current.live,
    picture: current.picture,
    standby: current.standby,
  };
}

/**
 * Follow the load of the live element from the status of its session: a
 * ready page has painted two animation frames later, and a page that fails
 * or that the frame cannot show has failed. A new mount of the element sets
 * its state back to loading, in `frame_mount_hook.ts`.
 */
export function useLivePaint(
  live: FrameElement,
  status: ShellFrameStatus,
  changed: () => void,
): void {
  useEffect(() => {
    if (status === "loading" || live.state === "painted") return;
    if (status !== "ready") {
      if (live.state === "failed") return;
      live.state = "failed";
      changed();
      return;
    }
    live.state = "ready";
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (live.state !== "ready") return;
        live.state = "painted";
        changed();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [changed, live, status]);
}
