/**
 * The chosen copy that a boundary list gives. A route's instance, and the
 * selected instance after the host scrolled the frame's page to it, take the
 * first copy whose range shows a box in the frame's first boundary list after
 * the selection or the scroll, else the first copy. Until that list comes,
 * the chosen copy stays. Only a key with more than one range asks for a list.
 * A request that fails leaves the copy, and a selection that changes before
 * its list comes takes nothing from it.
 */

import type { InstanceBoundary } from "@mokly/frame";
import type { ComponentRangeRecord } from "@mokly/model";

import type {
  CanvasSelected,
  CanvasSelectionState,
} from "./canvas_selection.js";
import { copiesOf } from "./instance_copies.js";

/** A request for the frame's next boundary list, for one selection. */
export interface CanvasListRequest {
  readonly selected: CanvasSelected;
}

export type CanvasListAction =
  | {
      type: "scrolled";
      /** The frame whose page the host scrolled to the instance `key`. */
      frame: string;
      key: string;
    }
  | {
      type: "listed";
      request: CanvasListRequest;
      /** The copy that the list shows, or none when the request failed. */
      copy: string | undefined;
    };

export function shownCopyReducer(
  state: CanvasSelectionState,
  action: CanvasListAction,
): CanvasSelectionState {
  const selected = state.selected;
  if (action.type === "scrolled")
    return selected?.kind === "instance" &&
      selected.frame === action.frame &&
      selected.key === action.key
      ? { ...state, listRequest: { selected } }
      : state;
  if (state.listRequest !== action.request) return state;
  if (
    selected !== action.request.selected ||
    selected?.kind !== "instance" ||
    action.copy === undefined ||
    action.copy === selected.copy
  )
    return { ...state, listRequest: undefined };
  return {
    ...state,
    listRequest: undefined,
    selected: { ...selected, copy: action.copy },
  };
}

/** The first copy of a key whose range has a box in a list, else the first copy. */
export function shownCopy(
  boundaries: readonly InstanceBoundary[],
  ranges: readonly ComponentRangeRecord[],
  key: string,
): string | undefined {
  const copies = copiesOf(ranges, key);
  const listed = boundaries.find((boundary) => boundary.key === key)?.ranges;
  const shows = new Set(
    listed?.filter(({ boxes }) => boxes.length > 0).map(({ id }) => id),
  );
  return copies.find((copy) => shows.has(copy)) ?? copies[0];
}
