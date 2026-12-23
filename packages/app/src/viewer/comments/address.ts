import { useCallback } from "react";

import {
  currentSearch,
  undoAddress,
  useAddressSearch,
  writeAddress,
} from "../../navigation/address";
import {
  readQuery,
  removeQueryKeys,
  setQueryValue,
} from "../../navigation/query";

/** The address key that names the open thread by its UUID. */
export const threadKey = "thread";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The open thread that a query names: one UUID, or nothing. `corrected` says
 * that the query carries the key with another value, which the viewer removes
 * with a correction.
 */
export function readThreadKey(search: string): {
  thread: string | undefined;
  corrected: boolean;
} {
  const raw = readQuery(search)[threadKey];
  if (raw === undefined) return { thread: undefined, corrected: false };
  if (typeof raw === "string" && uuid.test(raw))
    return { thread: raw, corrected: false };
  return { thread: undefined, corrected: true };
}

/** The address of `search` on the path the reader is on, with `thread` set. */
export function threadHref(
  pathname: string,
  search: string,
  thread: string | undefined,
): string {
  const query =
    thread === undefined
      ? removeQueryKeys(search, new Set([threadKey]))
      : setQueryValue(search, threadKey, thread);
  return query.length > 0 ? pathname + "?" + query : pathname;
}

/** The writes of the `thread` key, and the thread that the address names. */
export interface ThreadAddress {
  /** The open thread, or nothing for the list. */
  thread: string | undefined;
  /** Whether the address carries a value of the key that is no UUID. */
  corrected: boolean;
  /**
   * Open a thread: from the list, one new entry; from another thread, the
   * entry of that thread, replaced.
   */
  open: (thread: string) => void;
  /** The way back to the list, which undoes the entry that `open` pushed. */
  toList: () => void;
  /** Remove the key with a correction that keeps every other key. */
  drop: () => void;
}

/**
 * The open thread of the address. Opening a thread pushes one entry, as
 * opening a panel does, a move to another thread replaces it, and the way
 * back removes it.
 */
export function useThreadAddress(pathname: string): ThreadAddress {
  const search = useAddressSearch();
  const { thread, corrected } = readThreadKey(search);
  const write = useCallback(
    (next: string | undefined, replace: boolean) =>
      writeAddress(threadHref(pathname, currentSearch(), next), replace),
    [pathname],
  );
  const open = useCallback(
    (next: string) => {
      const shown = readThreadKey(currentSearch()).thread;
      if (shown === next) return;
      write(next, shown !== undefined);
    },
    [write],
  );
  const toList = useCallback(() => {
    if (readThreadKey(currentSearch()).thread === undefined) return;
    if (undoAddress()) return;
    write(undefined, true);
  }, [write]);
  const drop = useCallback(() => write(undefined, true), [write]);
  return { thread, corrected, open, toList, drop };
}
