import { keepQueryKeys, removeQueryKeys } from "../navigation/query";
import { viewerPage, viewerPageHref } from "../navigation/viewer-path";

import { viewerHref } from "./selection";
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
 * The query an address hands on to the reference that it leads to.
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
 * The new branch's address, `target`, after a start, with what it takes from
 * the address that the start left, so the new branch shows the same screen.
 */
export function startedHref(
  target: string,
  pathname: string,
  search: string,
): string {
  const { query } = viewerPage(pathname, search);
  return withQuery(target, keepQueryKeys(query, startedKeys));
}

/** An address with more query pairs, each as it was written. */
function withQuery(target: string, more: string): string {
  // The target can name its own reference in its query, before what travels.
  const [path, own = ""] = target.split("?");
  const query = [own, more].filter(Boolean).join("&");
  return viewerPageHref(query.length > 0 ? `${path}?${query}` : path);
}

/**
 * Replace an address with the reference that it leads to, while preserving
 * every query byte the resolution does not own. Invalid viewer state is the
 * one exception: its normal correction deliberately writes canonical values.
 */
export function referenceResolutionHref(
  pathname: string,
  search: string,
  state: ViewerUrlState,
  defaults: SelectionDefaults,
  corrected: boolean,
): string {
  const href = withQuery(pathname, carriedQuery(search));
  if (!corrected) return href;
  const [path, query = ""] = href.split("?");
  return viewerHref(path, state, defaults, query);
}
