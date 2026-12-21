import { openSettingsOver } from "../../settings/dialog-opening";
import { useThemeChoice } from "../../theme/scheme";
import type { AccountActions } from "../../viewer/account-menu";
import { overlayOpening } from "../../viewer/focus";
import type { ViewerSelection } from "../../viewer/host";
import type { NewBranchPlace } from "../../viewer/new-branch-trigger";
import type { PaletteActionInput } from "../../viewer/panels/palette-actions";
import type { PaletteScreens } from "../../viewer/panels/palette-screens";
import type { PaletteTab } from "../../viewer/panels/palette-tabs";
import { viewerHref } from "../../viewer/selection";
import type { PanelId } from "../../viewer/selection";

import { sharedScreen } from "./address-state";
import type { ViewerAddressState } from "./address-state";
import type { ViewerCatalogue } from "./viewer-catalogue";

/** What the palette reads of the viewer screen, beyond the open panel. */
export interface PaletteHost {
  tabHref: (tab: PaletteTab) => string;
  onTab: (tab: PaletteTab) => void;
  screens: PaletteScreens;
  onSelectScreen: (path: string) => void;
  actions: PaletteActionInput;
}

/** The viewer screen's writes that the palette's choices make. */
export interface PaletteWrites {
  account: AccountActions;
  go: (
    next: { selection: ViewerSelection; panel?: PanelId },
    push: boolean,
  ) => void;
  openPanel: (panel: PanelId) => void;
  closePanel: () => void;
}

/**
 * What the palette can list of the open catalogue: the index that the app
 * read for a ready publication, the wait for it, its failure, or nothing.
 */
export function paletteScreens(catalogue: ViewerCatalogue): PaletteScreens {
  const hosted = catalogue.hosted;
  if (hosted?.kind === "publication")
    return { status: "ready", index: hosted.index };
  if (hosted?.kind === "live" || catalogue.liveOrigin !== undefined)
    return { status: "none", live: true };
  if (catalogue.state.failure || catalogue.state.read.status === "failed")
    return { status: "failed", retry: catalogue.access.retry };
  return catalogue.publication?.state === "ready"
    ? { status: "waiting" }
    : { status: "none", live: false };
}

/**
 * The palette's tabs, screens and actions over the viewer screen. Every
 * choice ends the palette: a choice that changes the selection replaces the
 * palette's entry with the new selection, another overlay takes the
 * palette's entry, and an action in place closes the palette first.
 */
export function usePaletteHost(
  address: ViewerAddressState,
  title: string,
  catalogue: ViewerCatalogue,
  slots: { newBranch: NewBranchPlace; shareable: boolean },
  input: PaletteWrites,
): PaletteHost {
  const theme = useThemeChoice();
  const { pathname, search, defaults } = address;
  const selection = address.state.selection;
  const { go, closePanel } = input;
  // The address beneath the palette: this one, with no panel.
  const beneath = viewerHref(pathname, { selection }, defaults, search);
  const newBranch = slots.newBranch;
  return {
    tabHref: (tab) =>
      viewerHref(pathname, { selection, panel: tab }, defaults, search),
    onTab: input.openPanel,
    screens: paletteScreens(catalogue),
    onSelectScreen: (path) =>
      go({ selection: sharedScreen(selection, path) }, false),
    actions: {
      newBranch:
        newBranch.kind === "shown"
          ? () => {
              closePanel();
              newBranch.onOpen();
            }
          : undefined,
      share: slots.shareable ? () => input.openPanel("share") : undefined,
      copyLink: async () => {
        closePanel();
        const clipboard = globalThis.navigator.clipboard;
        if (!clipboard) return false;
        return clipboard
          .writeText(window.location.origin + beneath)
          .then(() => true)
          .catch(() => false);
      },
      view: selection.view,
      comparable: address.comparable,
      onView: (view) => go({ selection: { ...selection, view } }, false),
      projects: () => input.openPanel("projects"),
      settings: () => {
        // Settings takes the palette's entry, as another panel does.
        overlayOpening("account");
        openSettingsOver(
          "sections",
          { pathname, search: beneath.slice(pathname.length), title },
          undefined,
          true,
        );
      },
      scheme: theme.scheme,
      onTheme: (scheme) => {
        closePanel();
        theme.choose(scheme);
      },
      signOut: input.account.onSignOut,
    },
  };
}
