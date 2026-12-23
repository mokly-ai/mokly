import { useRouter } from "expo-router";

import type { Session } from "../../api/types";
import { replaceAddress } from "../../navigation/address";
import { signInHref } from "../../navigation/destinations";
import { removeQueryKeys } from "../../navigation/query";
import { openSettingsOver } from "../../settings/dialog-opening";
import { useThemeChoice } from "../../theme/scheme";
import type { AccountActions } from "../../viewer/account-menu";
import { catalogueReadiness } from "../../viewer/catalogue-readiness";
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
 * read for a ready publication, or the state of that read under the stage's
 * own rule, `catalogueReadiness`, or nothing to list.
 */
export function paletteScreens(
  catalogue: ViewerCatalogue,
  onReload: () => void = () => window.location.reload(),
): PaletteScreens {
  const hosted = catalogue.hosted;
  if (hosted?.kind === "publication")
    return { status: "ready", index: hosted.index };
  if (hosted?.kind === "live" || catalogue.liveOrigin !== undefined)
    return { status: "none", live: true };
  const publication = catalogue.publication;
  if (publication?.state !== "ready") return { status: "none", live: false };
  const readiness = catalogueReadiness(catalogue.access.state, catalogue.state);
  switch (readiness.kind) {
    case "refused":
    case "failed":
      return { status: "failed", retry: catalogue.access.retry };
    case "blocked":
      return {
        status: "blocked",
        catalogueUrl: publication.catalogueUrl ?? "",
      };
    case "version":
      return { status: "version", reload: onReload };
    case "opening":
    case "ready":
      return { status: "waiting" };
  }
}

/**
 * The palette's tabs, screens and actions over the viewer screen. Every
 * choice ends the palette: a choice that changes the selection replaces the
 * palette's entry with the new selection, another overlay takes the
 * palette's entry, and an action in place closes the palette first. A reader
 * who is not signed in has Sign in in place of the projects, Settings, Send
 * feedback and Sign out.
 */
export function usePaletteHost(
  address: ViewerAddressState,
  title: string,
  catalogue: ViewerCatalogue,
  slots: { newBranch: NewBranchPlace; shareable: boolean; session?: Session },
  input: PaletteWrites,
): PaletteHost {
  const theme = useThemeChoice();
  const { pathname, search, defaults } = address;
  const selection = address.state.selection;
  const { go, closePanel } = input;
  // The page beneath the palette: this address as it is, with no panel.
  const query = removeQueryKeys(search, new Set(["panel"]));
  const beneath = query ? `?${query}` : "";
  const newBranch = slots.newBranch;
  const router = useRouter();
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
      view: selection.view,
      comparable: address.comparable,
      onView: (view) => go({ selection: { ...selection, view } }, false),
      scheme: theme.scheme,
      onTheme: (scheme) => {
        closePanel();
        theme.choose(scheme);
      },
      ...(slots.session
        ? {
            projects: () => input.openPanel("projects"),
            feedback: () => input.openPanel("feedback"),
            settings: () => {
              // Settings takes the palette's entry, as another panel does.
              overlayOpening("account");
              openSettingsOver(
                "sections",
                { pathname, search: beneath, title },
                undefined,
                true,
              );
            },
            signOut: () => {
              closePanel();
              input.account.onSignOut();
            },
          }
        : {
            // Sign in takes the palette's entry and returns to the page
            // beneath it.
            signIn: () =>
              replaceAddress(router, signInHref(pathname + beneath)),
          }),
    },
  };
}
