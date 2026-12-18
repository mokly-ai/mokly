import { useCallback } from "react";

import {
  currentPathname,
  currentSearch,
  undoAddress,
  writeAddress,
} from "../../navigation/address";
import { removeQueryKeys } from "../../navigation/query";
import { overlayOpening } from "../../viewer/focus";
import type { ViewerSelection } from "../../viewer/host";
import { viewerHref } from "../../viewer/selection";
import type { PanelId, SelectionDefaults } from "../../viewer/selection";

const snapshotKeys: ReadonlySet<string> = new Set(["catalogueSnapshot"]);

/**
 * A newer publication can compare against a different base commit and lack
 * the removed record the snapshot names. The package shows its unavailable
 * state in place of the viewer when that record is missing. The replacement
 * removes the snapshot pairs and keeps all other pairs as written.
 */
export function removeSnapshot(): void {
  const search = currentSearch();
  const query = search.startsWith("?") ? search.slice(1) : search;
  const kept = removeQueryKeys(query, snapshotKeys);
  if (kept === query) return;
  const pathname = currentPathname();
  writeAddress(kept.length > 0 ? `${pathname}?${kept}` : pathname, true);
}

/**
 * The viewer's writes of its own address: a change of the selection or of
 * the open panel, the opening of a panel and its close.
 */
export function usePanelAddress(input: {
  pathname: string;
  search: string;
  defaults: SelectionDefaults;
  selection: ViewerSelection;
  panel: PanelId | undefined;
  closeMenus: () => void;
}) {
  const { pathname, search, defaults, selection, panel, closeMenus } = input;
  const go = useCallback(
    (next: { selection: ViewerSelection; panel?: PanelId }, push: boolean) => {
      // Every viewer change is a change to this page's own query, so it is
      // written rather than routed; `src/navigation/address.ts` says why that
      // is not the router's to do.
      // The address the reader is at, with only the viewer's keys changed:
      // `?settings=` is the page's, and a correction must not discard it.
      writeAddress(viewerHref(pathname, next, defaults, search), !push);
    },
    [pathname, defaults, search],
  );

  // One overlay is one entry: reaching another panel from the one that is open
  // replaces it, so closing either lands on the publication rather than on the
  // panel the reader came through.
  const openPanel = useCallback(
    (next: PanelId) => {
      closeMenus();
      overlayOpening(next);
      go({ selection, panel: next }, panel === undefined);
    },
    [closeMenus, go, selection, panel],
  );
  // Undo the entry the trigger pushed rather than writing another over it, so
  // one press of Back leaves the publication instead of retracing a step that
  // does nothing.
  const closePanel = useCallback(() => {
    if (undoAddress()) return;
    go({ selection }, false);
  }, [go, selection]);
  return { go, openPanel, closePanel };
}
