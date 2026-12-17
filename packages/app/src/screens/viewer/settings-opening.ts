import { useCallback } from "react";

import { openSettingsOver } from "../../settings/dialog-opening";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import { useAccountActions } from "../../viewer/menus";

/** Open one settings pane over the viewer, from the control that opened it. */
export type OpenViewerSettings = (
  pane: SurfaceId,
  opener: OverlayOpener,
  section?: SettingsSection,
) => void;

/**
 * The viewer's way into settings, and the account actions that use it.
 * Settings is one entry over the viewer, and it changes only this page's
 * query, so it is written rather than routed like every other panel. The
 * project's name names this page in the way back from the Billing route.
 */
export function useViewerSettings(input: {
  closeMenus: () => void;
  pathname: string;
  search: string;
  title: string;
}) {
  const { closeMenus, pathname, search, title } = input;
  const openSettings: OpenViewerSettings = useCallback(
    (pane, opener, section) => {
      closeMenus();
      overlayOpening(opener);
      openSettingsOver(pane, { pathname, search, title }, section);
    },
    [closeMenus, pathname, search, title],
  );
  const account = useAccountActions(closeMenus, (pane) =>
    openSettings(pane, "account"),
  );
  return { openSettings, account };
}
