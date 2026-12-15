/**
 * The stale rule of the matches that an element highlight and a scroll to an
 * element use, under the
 * [matching rules](../../../../docs/protocol/mokly-element-references.md#matching):
 * a match is stale when its frame's list changed or reset after it, or when
 * the frame answers a request for a matched or measured element with
 * `missing-instance`, because the page removed it. A stale match waits for
 * the frame's next list, which the frame's `layers` event starts, and matches
 * again in it. Only a description that matches no element of the frame's
 * latest list rejects with `missing-instance`.
 */

import type { ElementBoundary } from "@mokly/frame";
import { FrameError } from "@mokly/frame/internal";

import type { ElementRef } from "../host/types.js";

import {
  matchFrameElements,
  StaleElementList,
} from "./frame_element_descriptions.js";
import { listFailed, type FrameElementState } from "./frame_element_session.js";
import { prepareFrameElements } from "./frame_element_targets.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";

type ListedState = Extract<FrameElementState, { kind: "ready" }>;

/**
 * How long a host's call waits for the next list of a frame that answered
 * `missing-instance`, because a frame may send no `layers` event.
 */
export const NEXT_LIST_LIMIT = 5_000;

/**
 * Wait for the frame's next list: until its element state is no longer
 * `state`, because a list settled or failed, or the state reset. The wait
 * also ends when `current` turns false at a change of a frame's state. It
 * resolves false when `limit` milliseconds pass first.
 */
export function nextFrameList(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  state: FrameElementState,
  current: () => boolean,
  limit?: number,
): Promise<boolean> {
  const { elements } = registry;
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = (changed: boolean) => {
      unsubscribe();
      clearTimeout(timer);
      resolve(changed);
    };
    const unsubscribe = elements.subscribe(() => {
      if (elements.getState(session) !== state || !current()) end(true);
    });
    if (elements.getState(session) !== state) end(true);
    else if (limit !== undefined) timer = setTimeout(() => end(false), limit);
  });
}

/** The listed state of a frame whose list changed, or a failed list's error. */
async function latestState(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  current: () => boolean,
): Promise<ListedState> {
  if (listFailed(registry.elements.getState(session)))
    throw new FrameError("unavailable");
  return prepareFrameElements(registry, session, current);
}

/** The match of descriptions in a frame's latest list, with that list. */
export interface LatestFrameMatch {
  state: ListedState;
  elements: readonly number[];
  boundaries: readonly ElementBoundary[];
}

/**
 * Match descriptions in the latest list of a frame, under the stale rule. A
 * latest list that fails rejects with `unavailable`. With `limit`, a frame
 * whose next list does not come within it rejects with `missing-instance`.
 */
export async function matchLatestFrameElements(
  registry: ShellFrameRegistry,
  session: ShellFrameSession,
  descriptions: readonly ElementRef[],
  measured: boolean,
  current: () => boolean,
  limit?: number,
): Promise<LatestFrameMatch> {
  let state = await prepareFrameElements(registry, session, current);
  for (;;) {
    try {
      const matched = await matchFrameElements(
        registry,
        session,
        state,
        descriptions,
        measured,
      );
      if (registry.elements.getState(session) === state)
        return { state, ...matched };
    } catch (error) {
      // An error of a list that is no longer the latest is stale too.
      const stale = error instanceof StaleElementList;
      if (!stale && registry.elements.getState(session) === state) throw error;
      const listed =
        !stale ||
        (await nextFrameList(registry, session, state, current, limit));
      if (!listed) throw new FrameError("missing-instance");
    }
    state = await latestState(registry, session, current);
  }
}
