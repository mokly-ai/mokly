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
export const threadKey = "commentThread";

/** The key that links gave the open thread before a project had threads. */
const earlierKey = "thread";

const threadKeys: ReadonlySet<string> = new Set([threadKey, earlierKey]);

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The open thread that a query names: one UUID, or nothing. `corrected` says
 * that the query carries the key with another value, which the viewer removes
 * with a correction. `earlier` says that the query still has the earlier key,
 * which the viewer replaces.
 */
export function readThreadKey(search: string): {
  thread: string | undefined;
  corrected: boolean;
  earlier: boolean;
} {
  const query = readQuery(search);
  const raw = query[threadKey] ?? query[earlierKey];
  const earlier = query[earlierKey] !== undefined;
  if (raw === undefined)
    return { thread: undefined, corrected: false, earlier };
  if (typeof raw === "string" && uuid.test(raw))
    return { thread: raw, corrected: false, earlier };
  return { thread: undefined, corrected: true, earlier };
}

/** The address of `search` on the path the reader is on, with the thread set. */
export function threadHref(
  pathname: string,
  search: string,
  thread: string | undefined,
): string {
  const query =
    thread === undefined
      ? removeQueryKeys(search, threadKeys)
      : setQueryValue(
          removeQueryKeys(search, new Set([earlierKey])),
          threadKey,
          thread,
        );
  return query.length > 0 ? pathname + "?" + query : pathname;
}

/** The writes of the open thread's key, and the thread that the address names. */
export interface ThreadAddress {
  /** The open thread, or nothing for the list. */
  thread: string | undefined;
  /** Whether the address carries a value of the key that is no UUID. */
  corrected: boolean;
  /** Whether the address names the thread by the earlier key. */
  earlier: boolean;
  /**
   * Open a thread: from the list, one new entry; from another thread, the
   * entry of that thread, replaced.
   */
  open: (thread: string) => void;
  /** The way back to the list, which undoes the entry that `open` pushed. */
  toList: () => void;
  /** Remove the key with a correction that keeps every other key. */
  drop: () => void;
  /** Give the thread its key of today in the same entry. */
  rename: () => void;
}

/**
 * The open thread of the address. Opening a thread pushes one entry, as
 * opening a panel does, a move to another thread replaces it, and the way
 * back removes it.
 */
export function useThreadAddress(pathname: string): ThreadAddress {
  const search = useAddressSearch();
  const { thread, corrected, earlier } = readThreadKey(search);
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
  const rename = useCallback(
    () => write(readThreadKey(currentSearch()).thread, true),
    [write],
  );
  return { thread, corrected, earlier, open, toList, drop, rename };
}
