import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";

import type {
  DesktopLocalBridge,
  LocalCheckout,
  LocalRepositories,
  LocalRepository,
} from "../../../../desktop/src/local-bridge";
import { useDocumentTitle } from "../../layout/document-title";
import {
  checkoutName,
  checkoutShows,
  homeRelative,
} from "../../local/host-view";
import { useAddFlow } from "../../local/use-add-flow";
import { useCreateProject } from "../../local/use-create-project";
import { writeAddress } from "../../navigation/address";
import { writeLastCheckout } from "../../navigation/last-opened";
import { localPath } from "../../navigation/local-path";
import { readQuery } from "../../navigation/query";
import { useDesktopSignIn } from "../../navigation/use-desktop-sign-in";
import { openSettingsOver } from "../../settings/dialog-opening";
import type { SurfaceId } from "../../settings/panes";
import { useReaderScheme } from "../../theme/scheme";
import { barPlacement } from "../../viewer/bar";
import { CompactBarProvider, useViewerBarWidth } from "../../viewer/bar-width";
import { overlayOpening, useOverlayFocus } from "../../viewer/focus";
import type { OverlayOpener } from "../../viewer/focus";
import { localSlots } from "../../viewer/local/local-bar";
import type { LocalSlotInput } from "../../viewer/local/local-bar";
import { LocalMoreSheet } from "../../viewer/local/local-more";
import { useAccountActions, useViewerMenus } from "../../viewer/menus";
import { localPanels } from "../../viewer/selection";
import type {
  LocalPanelId,
  SelectionDefaults,
  ViewerUrlState,
} from "../../viewer/selection";
import { ViewerBody } from "../viewer/body";
import { carrierLookup, useSlotRefs } from "../viewer/carriers";
import { usePanelWrites } from "../viewer/panel-address";

import { useLocalIdentity } from "./local-identity";
import { LocalPanelHost } from "./local-panel-host";
import { LocalStage } from "./local-stage";
import { viewerScreen } from "./local-wait";

/** Repositories opens from the project control's place, the switcher from the pill. */
function localOpener(
  _open: LocalPanelId | undefined,
  next: LocalPanelId,
): OverlayOpener {
  return next === "repositories" ? "projects" : "switcher";
}

/** The checkout's address, which the route read for the screen. */
export interface LocalAddressState {
  pathname: string;
  search: string;
  state: ViewerUrlState<LocalPanelId>;
  defaults: SelectionDefaults;
}

/**
 * One checkout in the desktop app's window: the bar with the repository, the
 * checkout pill and the identity, or More on the compact bar, over the
 * checkout's live screens or its host's card. The address holds the
 * selection and the open panel. Settings opens over the checkout as in the
 * cloud viewer, and Sign in opens the approval page with this address as the
 * way back.
 */
export function LocalViewerScreen({
  bridge,
  snapshot,
  repository,
  checkout,
  address,
}: {
  bridge: DesktopLocalBridge;
  snapshot: LocalRepositories;
  repository: LocalRepository;
  checkout: LocalCheckout;
  address: LocalAddressState;
}) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const bar = useViewerBarWidth(root);
  const placement = barPlacement(bar.compact);
  const { pathname, search, state, defaults } = address;
  const settingsRequested = readQuery(search).settings !== undefined;
  const panel = settingsRequested ? undefined : state.panel;
  const overlay = settingsRequested ? "settings" : panel;
  const refs = useSlotRefs();
  useOverlayFocus(overlay, carrierLookup(refs, placement));
  const menus = useViewerMenus(placement.compact, overlay !== undefined);
  const { closeMenus, sheet } = menus;
  const beneath = overlay !== undefined || sheet;
  const { go, openPanel, closePanel } = usePanelWrites({
    pathname,
    search,
    defaults,
    selection: state.selection,
    panel,
    closeMenus,
    panels: localPanels,
    opener: localOpener,
  });
  useEffect(
    () => writeLastCheckout(repository.folder, checkout.id),
    [repository.folder, checkout.id],
  );

  const openSettings = useCallback(
    (pane: SurfaceId) => {
      closeMenus();
      overlayOpening("account");
      openSettingsOver(pane, { pathname, search, title: repository.name });
    },
    [closeMenus, pathname, search, repository.name],
  );
  const account = useAccountActions(closeMenus, openSettings);
  const signIn = useDesktopSignIn(pathname + search);
  const identity = useLocalIdentity(account, signIn.press);
  const follow = useCallback((href: string) => router.push(href), [router]);
  const createProject = useCreateProject(follow);
  const flow = useAddFlow(bridge);
  const openCheckout = useCallback(
    (checkoutId: string) => writeAddress(localPath(checkoutId), false),
    [],
  );
  const hostActions = useMemo(
    () => ({
      retry: () => bridge.retry(checkout.id),
      checkForUpdates: () => bridge.checkForUpdates(),
    }),
    [bridge, checkout.id],
  );
  useDocumentTitle(beneath ? undefined : repository.name);

  const slotInput: LocalSlotInput = {
    repository: {
      name: repository.name,
      folder: homeRelative(repository.folder, snapshot.homeFolder),
    },
    checkout: checkoutName(checkout),
    shows: checkoutShows(checkout.host),
    panel,
    identity,
    placement,
    refs,
    ...menus.slots,
    onPanel: openPanel,
  };
  const viewer = {
    theme: useReaderScheme(),
    selection: state.selection,
    onSelectionChange: (selection: typeof state.selection) =>
      go({ selection, panel }, false),
    slots: localSlots(slotInput),
  };
  return (
    <div ref={root} className={viewerScreen} data-mkc-screen="local-viewer">
      {bar.probe}
      <CompactBarProvider compact={bar.compact} labels={bar.labels}>
        <ViewerBody
          beneath={beneath}
          heading={repository.name}
          stage={
            <LocalStage
              host={checkout.host}
              viewer={viewer}
              actions={hostActions}
            />
          }
        />
      </CompactBarProvider>
      {sheet && <LocalMoreSheet input={slotInput} />}
      {panel && (
        <LocalPanelHost
          panel={panel}
          snapshot={snapshot}
          repository={repository}
          checkout={checkout}
          flow={flow}
          actions={{
            onFollow: follow,
            onSignIn: signIn.press,
            createProject,
          }}
          onOpenCheckout={openCheckout}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
