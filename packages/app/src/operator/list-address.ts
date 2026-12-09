import { useCallback, useEffect, useState } from "react";

import {
  useAddressPathname,
  useAddressSearch,
  writeAddress,
} from "../navigation/address";
import { readQuery, removeQueryKeys, setQueryValue } from "../navigation/query";

/**
 * How long a search waits after the last keystroke before it reads the list,
 * so a word typed at speed is one read and not one for each letter.
 */
export const searchSettleMs = 250;

/** The list's own keys in its address: the search and the page's cursor. */
export interface ListKeys {
  search?: string;
  cursor?: string;
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** The search a text asks for: none for an empty or blank text. */
export function searchOf(text: string | undefined): string | undefined {
  return text === undefined || text.trim() === "" ? undefined : text;
}

/** The list's keys as one query string holds them. */
export function readListKeys(search: string): ListKeys {
  const query = readQuery(search);
  const text = searchOf(single(query.search));
  const cursor = single(query.cursor);
  return {
    ...(text === undefined ? {} : { search: text }),
    ...(cursor === undefined || cursor === "" ? {} : { cursor }),
  };
}

/**
 * The address of a list page: the path, the list's own keys as `keys` gives
 * them, and every other pair of the current query unchanged.
 */
export function listAddress(
  pathname: string,
  current: string,
  keys: ListKeys,
): string {
  let query = removeQueryKeys(current, new Set(["search", "cursor"]));
  if (keys.search !== undefined)
    query = setQueryValue(query, "search", keys.search);
  if (keys.cursor !== undefined)
    query = setQueryValue(query, "cursor", keys.cursor);
  return pathname + (query === "" ? "" : "?" + query);
}

/**
 * A list's place in its address. The search field holds a draft, which
 * replaces the address's search once the operator stops typing, and goes back
 * to the first page. The next page is a new history entry, so the browser's
 * back step returns to the earlier page, and a step back or forward puts that
 * page's search back in the field.
 */
export function useListAddress() {
  const pathname = useAddressPathname();
  const current = useAddressSearch();
  const { search, cursor } = readListKeys(current);
  const [draft, setDraft] = useState(search ?? "");

  // The address moved without the field, by a step back or forward or by
  // Clear search: the field shows the search the address now holds. A draft
  // that already asks for it, such as one with a trailing space, stays.
  useEffect(() => {
    setDraft((typed) => (searchOf(typed) === search ? typed : (search ?? "")));
  }, [search]);

  useEffect(() => {
    const wanted = searchOf(draft);
    if (wanted === search) return;
    const timer = setTimeout(() => {
      writeAddress(listAddress(pathname, current, { search: wanted }), true);
    }, searchSettleMs);
    return () => clearTimeout(timer);
  }, [current, draft, pathname, search]);

  const clear = useCallback(() => {
    setDraft("");
    writeAddress(listAddress(pathname, current, {}), true);
  }, [current, pathname]);
  const next = useCallback(
    (nextCursor: string) => {
      writeAddress(
        listAddress(pathname, current, { search, cursor: nextCursor }),
        false,
      );
    },
    [current, pathname, search],
  );
  return { search, cursor, draft, setDraft, clear, next };
}
