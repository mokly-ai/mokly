import { useCallback, useEffect } from "react";

import { undoAddress, writeAddress } from "../../navigation/address";
import { newNavigation } from "../../navigation/navigation-id";
import { removeQueryKeys, setQueryValue } from "../../navigation/query";
import { viewerPageHref } from "../../navigation/viewer-path";
import { overlayOpening } from "../../viewer/focus";
import type { ViewerSelection } from "../../viewer/host";
import { openingOpener } from "../../viewer/panels/palette-tabs";
import { viewerHref } from "../../viewer/selection";
import type {
  PanelId,
  SelectionDefaults,
  ViewerUrlState,
} from "../../viewer/selection";

import { sharedScreen } from "./address-state";
import type { ViewerAddressState } from "./address-state";

const panelKeys = new Set(["panel"]);

/** The page's own query with no panel: no other byte changes. */
export function queryBeneath(search: string): string {
  const query = removeQueryKeys(search, panelKeys);
  return query.length > 0 ? `?${query}` : "";
}

/** The page's own address with this panel open: no other byte changes. */
export function panelHref(
  pathname: string,
  search: string,
  panel: PanelId,
): string {
  return `${pathname}?${setQueryValue(search, "panel", panel)}`;
}

/**
 * The viewer's writes of its own address: a change of the selection or of
 * the open panel, the opening of a panel and its close.
 */
export function usePanelAddress(input: {
  pathname: string;
  search: string;
  defaults: SelectionDefaults;
  state: ViewerUrlState;
  panel: PanelId | undefined;
  closeMenus: () => void;
}) {
  const { pathname, search, defaults, state, panel, closeMenus } = input;
  const { selection } = state;
  const go = useCallback(
    (
      next: { selection: ViewerSelection; panel?: PanelId },
      push: boolean,
      navigation?: string,
    ) => {
      // Every viewer change is a change to this page's own query, so it is
      // written rather than routed; `src/navigation/address.ts` says why that
      // is not the router's to do.
      // The address the reader is at, with only the viewer's keys changed:
      // `?settings=` is the page's, and a correction must not discard it.
      const { screen, viewport, scheme } = next.selection;
      const moves =
        screen !== selection.screen ||
        viewport !== selection.viewport ||
        scheme !== selection.scheme;
      writeAddress(
        viewerHref(pathname, next, defaults, search),
        !push,
        navigation ?? (moves ? newNavigation() : undefined),
      );
    },
    [pathname, defaults, search, selection],
  );

  // One overlay is one entry: reaching another panel from the one that is open
  // replaces it, so closing either lands on the publication rather than on the
  // panel the reader came through. A change of the palette's tab keeps the
  // control that opened the palette, which takes the focus back.
  const openPanel = useCallback(
    (next: PanelId) => {
      closeMenus();
      const opener = openingOpener(panel, next);
      if (opener !== undefined) overlayOpening(opener);
      writeAddress(panelHref(pathname, search, next), panel !== undefined);
    },
    [closeMenus, pathname, search, panel],
  );
  // Undo the entry the trigger pushed rather than writing another over it, so
  // one press of Back leaves the publication instead of retracing a step that
  // does nothing.
  const closePanel = useCallback(() => {
    if (undoAddress()) return;
    writeAddress(pathname + queryBeneath(search), true);
  }, [pathname, search]);
  const selectScreen = (screen?: string) =>
    go({ selection: sharedScreen(selection, screen), panel }, false);
  // A previous version belongs to one publication, so it ends when the reader
  // leaves that publication for a newer one at the same address.
  const leaveSnapshot = () => {
    if (selection.snapshotId !== undefined) selectScreen(selection.screen);
  };
  return { go, openPanel, closePanel, selectScreen, leaveSnapshot };
}

/**
 * Replace an address that is not the one to show, until a redirect takes its
 * place: a value that the viewer cannot take leaves it, and an earlier link's
 * branch and screen move into its path with every other query byte kept.
 */
export function useAddressCorrection(
  address: ViewerAddressState,
  go: (next: ViewerUrlState, push: boolean) => void,
  redirected: boolean,
): void {
  const { pathname, search, state, corrected, moved } = address;
  useEffect(() => {
    if (redirected) return;
    if (corrected) go(state, false);
    else if (moved) writeAddress(viewerPageHref(pathname + search), true);
  }, [redirected, corrected, moved, go, state, pathname, search]);
}
