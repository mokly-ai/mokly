import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";

import { setAgentFavourites } from "./agent-models";
import type { AgentChoice } from "./agent-models";

/**
 * The saves of a member's favourites (`settings-dialog-agents.md`,
 * "Favourites"), with one owner for each signed-in member, above the settings
 * dialog. So the Favourites section that opens again shows the save that an
 * earlier opening started, and the failure of a save that ended after the
 * section closed. One save runs at a time: the section refuses a change while
 * one runs, so no later save can overtake an earlier one.
 */

/**
 * A favourite as a row of the Favourites section: its choice, and a local ID
 * that names the row while its model and effort change.
 */
export interface FavouriteItem {
  id: string;
  choice: AgentChoice;
}

/** The change that started a save, whose control shows the work. */
export type FavouritesEdit = "add" | "move" | "pick" | "remove";

/** A save that runs. */
export interface FavouritesSave {
  /**
   * The rows that the section shows while the save runs: the list that it
   * sends, or, for a removal, the list with the removed row in its place.
   */
  shown: readonly FavouriteItem[];
  /** The list that the save sends. */
  sent: readonly AgentChoice[];
  edit: FavouritesEdit;
  /** The ID of the row that the change added, moved, picked or removed. */
  row: string;
}

/** What a member's saves are doing. */
export interface FavouritesSaves {
  /** The save that runs, if one runs. */
  saving: FavouritesSave | undefined;
  /** Why the last save failed, until the next one starts. */
  failure: ApiError | undefined;
}

/** One member's saves, and who listens to them. */
interface Owner {
  state: FavouritesSaves;
  readonly listeners: Set<() => void>;
  /** The sections that take each list that the account saved. */
  readonly answers: Set<(saved: AgentChoice[]) => void>;
}

const idle: FavouritesSaves = { saving: undefined, failure: undefined };

/** The owner of each signed-in member's saves, by the member's ID. */
const owners = new Map<string, Owner>();

function ownerOf(member: string): Owner {
  const held = owners.get(member);
  if (held !== undefined) return held;
  const owner: Owner = {
    state: idle,
    listeners: new Set(),
    answers: new Set(),
  };
  owners.set(member, owner);
  return owner;
}

function update(owner: Owner, state: FavouritesSaves): void {
  owner.state = state;
  for (const listener of owner.listeners) listener();
}

/**
 * Start a save of the member's favourites, unless one runs. Each list that
 * the account saves goes to the sections that show it, and then `onTaken`
 * runs, such as a new read of the model menus' favourites. A failure stays
 * until the next save, also after the section closed. Answers whether the
 * save started.
 */
export function saveFavourites(
  member: string,
  save: FavouritesSave,
  onTaken: () => void,
): boolean {
  const owner = ownerOf(member);
  if (owner.state.saving !== undefined) return false;
  update(owner, { saving: save, failure: undefined });
  void setAgentFavourites(save.sent).then(
    (saved) => {
      try {
        for (const answer of owner.answers) answer(saved);
      } finally {
        update(owner, idle);
      }
      onTaken();
    },
    (caught: unknown) =>
      update(owner, {
        saving: undefined,
        failure: asApiError(caught) ?? unexpectedError(),
      }),
  );
  return true;
}

/**
 * The member's saves, for a section that shows them. `onSaved` takes each
 * list that the account saves while the caller is mounted.
 */
export function useFavouritesSaves(
  member: string,
  onSaved: (saved: AgentChoice[]) => void,
): FavouritesSaves {
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = ownerOf(member);
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    [member],
  );
  const read = useCallback(() => owners.get(member)?.state ?? idle, [member]);
  const state = useSyncExternalStore(subscribe, read, read);
  const latest = useRef(onSaved);
  useEffect(() => {
    latest.current = onSaved;
  });
  useEffect(() => {
    const { answers } = ownerOf(member);
    const answer = (saved: AgentChoice[]) => latest.current(saved);
    answers.add(answer);
    return () => {
      answers.delete(answer);
    };
  }, [member]);
  return state;
}
