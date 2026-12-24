import { useRouter } from "expo-router";
import { useCallback } from "react";

import { signInHref } from "../../navigation/destinations";
import { openSettingsOver } from "../../settings/dialog-opening";
import type { SurfaceId } from "../../settings/panes";
import type { SettingsSection } from "../../settings/routes";
import type { AccountActions } from "../../viewer/account-menu";
import { overlayOpening } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import { useAccountActions } from "../../viewer/menus";

/**
 * The settings dialog over the viewer, and the account rows' actions, which
 * open it. Settings is one entry over the viewer, and it changes only this
 * page's query, so it is written rather than routed like every other panel.
 * The project's name, `title`, names this page in the way back from the
 * Billing route. Sign in returns to this page as it is.
 */
export function useViewerSettings(
  closeMenus: () => void,
  page: { pathname: string; search: string; title: string },
) {
  const { pathname, search, title } = page;
  const router = useRouter();
  const openSettings = useCallback(
    (pane: SurfaceId, opener: OverlayOpener, section?: SettingsSection) => {
      closeMenus();
      overlayOpening(opener);
      openSettingsOver(pane, { pathname, search, title }, section);
    },
    [closeMenus, pathname, search, title],
  );
  const signedIn = useAccountActions(closeMenus, (pane) =>
    openSettings(pane, "account"),
  );
  const account: AccountActions = {
    ...signedIn,
    onSignIn: () => {
      closeMenus();
      router.push(signInHref(pathname + search));
    },
  };
  return { openSettings, account };
}
