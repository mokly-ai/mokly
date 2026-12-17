import { useCallback } from "react";

import { undoAddress, writeAddress } from "../../navigation/address";
import { overlayOpening } from "../../viewer/focus";
import type { ViewerSelection } from "../../viewer/host";
import { cloudPanels, viewerHref } from "../../viewer/selection";
import type { PanelId, SelectionDefaults } from "../../viewer/selection";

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
      writeAddress(
        viewerHref(pathname, next, defaults, cloudPanels, search),
        !push,
      );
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
