import { pagePath } from "../../navigation/viewer-path";
import type { BarPlacement } from "../../viewer/bar";
import { addressPlace, useOverlayFocus } from "../../viewer/focus";
import { useViewerMenus } from "../../viewer/menus";
import type { PanelId } from "../../viewer/selection";

import { carrierLookup } from "./carriers";
import type { SlotRefs } from "./carriers";
import { useNewBranchDialog } from "./new-branch-host";

/**
 * The one overlay over the viewer: the settings dialog or a panel that the
 * address opens, which come before the New branch dialog, or that dialog.
 * Focus returns to the carrier of an overlay that the reader dismisses, and
 * goes to the viewer after a choice that led elsewhere, the menus close
 * under an overlay, and the cloud body gives up its landmark while an
 * overlay or More's sheet is open.
 */
export function useViewerOverlay(
  address: {
    pathname: string;
    search: string;
    settingsRequested: boolean;
    panel: PanelId | undefined;
  },
  refs: SlotRefs,
  placement: BarPlacement,
) {
  const dialog = useNewBranchDialog(pagePath(address.pathname));
  const overlay = address.settingsRequested
    ? "settings"
    : (address.panel ?? (dialog.open ? "new-branch" : undefined));
  useOverlayFocus(
    overlay,
    addressPlace(address.pathname, address.search),
    carrierLookup(refs, placement),
  );
  const menus = useViewerMenus(placement.compact, overlay !== undefined);
  return {
    dialog,
    overlay,
    menus,
    beneath: overlay !== undefined || menus.sheet,
  };
}
