import { keepQueryKeys, removeQueryKeys } from "../navigation/query";

import { cloudPanels, viewerHref } from "./selection";
import type { SelectionDefaults, ViewerUrlState } from "./selection";

/**
 * The query keys a resolution leaves behind.
 *
 * `branch` and `commit` name the reference the address asked for, and the
 * address that replaces it names its own. `screen` is the key React
 * Navigation reserves for navigating into a nested navigator: the application
 * neither reads nor writes it, and this is the one place a query the reader
 * supplied crosses into a router navigation, so it is where that property is
 * enforced rather than only documented.
 */
const droppedKeys = new Set(["branch", "commit", "screen"]);

/**
 * The query an address hands on to the reference at the commit it resolved to.
 *
 * The resolution is a router navigation rather than a write, so the query it
 * arrives with is the one built here. Everything the reader's link named
 * travels — the settings pane it asked for, the viewport and scheme it pinned —
 * because a reader who opens a link with the account dialog named expects the
 * dialog. Only the keys above are left behind.
 */
export function carriedQuery(search: string): string {
  return removeQueryKeys(search, droppedKeys);
}

/**
 * The viewer's keys that a start carries to the new branch's address: the
 * screen, the view, the viewport, the scheme, the search and the tags. A
 * removed record's snapshot belongs to the publication that it came from, and
 * the reference, the panel and the settings are the old address's own.
 */
const startedKeys = new Set([
  "view",
  "catalogueScreen",
  "viewport",
  "scheme",
  "search",
  "tag",
]);

/**
 * The query that the new branch's address takes after a start, from the
 * address that the start left, so the new branch shows the same screen.
 */
export function startedQuery(search: string): string {
  return keepQueryKeys(search, startedKeys);
}

/**
 * Replace an address with its reference at the commit it resolved to, while
 * preserving every query byte the resolution does not own. Invalid viewer state is the one exception:
 * its normal correction deliberately writes canonical values.
 */
export function referenceResolutionHref(
  pathname: string,
  search: string,
  state: ViewerUrlState,
  defaults: SelectionDefaults,
  corrected: boolean,
): string {
  // The target names its own reference in its query, before what travels.
  const [path, own = ""] = pathname.split("?");
  const carried = [own, carriedQuery(search)].filter(Boolean).join("&");
  const rawSearch = carried.length > 0 ? `?${carried}` : "";
  return corrected
    ? viewerHref(path, state, defaults, cloudPanels, rawSearch)
    : path + rawSearch;
}
