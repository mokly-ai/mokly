import { useCallback } from "react";

import { undoAddress, writeAddress } from "../../navigation/address";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import type { ViewerSelection } from "../../viewer/host";
import { openingOpener } from "../../viewer/panels/palette-tabs";
import { cloudPanels, viewerHref } from "../../viewer/selection";
import type { PanelId, SelectionDefaults } from "../../viewer/selection";

/** What a route's panel writes read: the address and the route's panels. */
interface PanelWriteInput<Panel extends string> {
  pathname: string;
  search: string;
  defaults: SelectionDefaults;
  selection: ViewerSelection;
  panel: Panel | undefined;
  closeMenus: () => void;
  /** The panels that the route keeps, which the writer writes. */
  panels: readonly Panel[];
  /**
   * The bar's action that opens the next panel, to which its close returns
   * focus, or none when the open panel's control keeps it.
   */
  opener: (open: Panel | undefined, next: Panel) => OverlayOpener | undefined;
}

/**
 * The cloud viewer's writes of its own address: a change of the selection or
 * of the open panel, the opening of a panel and its close.
 */
export function usePanelAddress(
  input: Omit<PanelWriteInput<PanelId>, "panels" | "opener">,
) {
  return usePanelWrites({
    ...input,
    panels: cloudPanels,
    opener: openingOpener,
  });
}

/**
 * A viewer route's writes of its own address, for the panels that the route
 * keeps: a change of the selection or of the open panel, the opening of a
 * panel and its close.
 */
export function usePanelWrites<Panel extends string>(
  input: PanelWriteInput<Panel>,
) {
  const { pathname, search, defaults, selection, panel, closeMenus } = input;
  const { panels, opener } = input;
  const go = useCallback(
    (next: { selection: ViewerSelection; panel?: Panel }, push: boolean) => {
      // Every viewer change is a change to this page's own query, so it is
      // written rather than routed; `src/navigation/address.ts` says why that
      // is not the router's to do.
      // The address the reader is at, with only the viewer's keys changed:
      // `?settings=` is the page's, and a correction must not discard it.
      writeAddress(viewerHref(pathname, next, defaults, panels, search), !push);
    },
    [pathname, defaults, search, panels],
  );

  // One overlay is one entry: reaching another panel from the one that is open
  // replaces it, so closing either lands on the publication rather than on the
  // panel the reader came through. A change of the palette's tab keeps the
  // control that opened the palette, which takes the focus back.
  const openPanel = useCallback(
    (next: Panel) => {
      closeMenus();
      const action = opener(panel, next);
      if (action !== undefined) overlayOpening(action);
      go({ selection, panel: next }, panel === undefined);
    },
    [closeMenus, go, selection, panel, opener],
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
