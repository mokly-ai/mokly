import { readViewerState } from "../viewer/selection";

import { currentNavigation, withNavigation } from "./navigation-id";
import { readQuery } from "./query";
import { viewerPage } from "./viewer-path";

/**
 * A step through the history that only closes or opens an overlay.
 *
 * An overlay, such as Share or a comment thread, has an entry of its own over
 * the entry of its page. A move that Follow makes while the overlay is open
 * names its navigation in the overlay's entry only, so the entry under it keeps
 * an earlier one. A step between the two that keeps the place opens no page, so
 * the entry that it lands on joins the navigation of the entry that it left.
 */
interface ShownEntry {
  pathname: string;
  search: string;
  navigation: string | undefined;
}

let shown: ShownEntry | undefined;

/** Record the entry that the reader is on, after a write or a routed step. */
export function noteShownEntry(): void {
  if (!window.location) return;
  const { pathname, search } = window.location;
  shown = { pathname, search, navigation: currentNavigation() };
}

/** What an entry shows under its overlays, whether it names a default or not. */
function placeOf({ pathname, search }: ShownEntry): string {
  const { path, query } = viewerPage(pathname, search);
  const keys = readQuery(query);
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const { screen, viewport, scheme } = readViewerState(keys, {
    scheme: dark ? "dark" : "light",
  }).state.selection;
  const { branch, commit } = keys;
  return JSON.stringify([path, branch, commit, screen, viewport, scheme]);
}

/** Judge a step within one page of the router, once the reader landed. */
export function joinOverlayStep(): void {
  const left = shown;
  noteShownEntry();
  if (!left || !shown || left.navigation === shown.navigation) return;
  if (placeOf(left) !== placeOf(shown)) return;
  window.history.replaceState(
    withNavigation(window.history.state, left.navigation),
    "",
  );
}
