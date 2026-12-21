/**
 * Whether a host takes the search keys, and the call that hands one over. A
 * host takes them with its `onSearchKey` event: the shell then calls it in
 * place of moving focus to its own search field, and the field shows no key
 * hint. Without a host, or with a host that does not take them, the keys
 * move focus to the field.
 */

import { createContext, useContext } from "react";

/** The call that hands a search key to the host, or none. */
export type SearchKeyHost = (() => void) | undefined;

export const SearchKeyHostContext = createContext<SearchKeyHost>(undefined);

/** The host's call for the search keys, while a host takes them. */
export function useSearchKeyHost(): SearchKeyHost {
  return useContext(SearchKeyHostContext);
}
