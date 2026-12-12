/** Shared React-owned shell layout for embedded viewer roots. */

import { useCallback, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { EmbeddedLayout } from "@mokly/ui/embedded-layout";

import type {
  ViewerEvents,
  ViewerHostTab,
  ViewerMarker,
  ViewerSlots,
  ViewerTheme,
} from "../host/types.js";

import { ChangesStartProvider } from "./changes_start.js";
import { ShellFrameMarkerLayer } from "./frame_marker_layer.js";
import { HostTabsProvider, hostTabWidth } from "./host_tab.js";
import { useShellFragment, useShellIdentifier } from "./identifier_context.js";
import { CatalogueNav } from "./nav.js";
import { usePanelBounds } from "./nav_resize.js";
import { useShellRoot } from "./root_context.js";
import { useCanvasLayoutParts } from "./sheets.js";
import { StatusEndProvider } from "./status_end.js";
import { useShellStore } from "./store_context.js";
import { useShellBindings } from "./store_interactions.js";
import { normalizeTheme } from "./theme.js";
import { TopBar } from "./top_bar.js";
import { ShellMain } from "./views.js";

/** The host tabs of a host that gives none, the same on each render. */
const NO_HOST_TABS: readonly ViewerHostTab[] = [];

export interface EmbeddedViewerShellProps {
  inspection?: ReactNode;
  markers?: readonly ViewerMarker[];
  onError?: ViewerEvents["onError"];
  onMarkerChange?: ViewerEvents["onMarkerChange"];
  rootRef?: RefObject<HTMLDivElement | null>;
  slots?: ViewerSlots;
  theme?: ViewerTheme;
}

/** Render the actual shell components while preserving ordinary host slots. */
export function EmbeddedViewerShell({
  inspection,
  markers = [],
  onError,
  onMarkerChange,
  rootRef,
  slots,
  theme,
}: EmbeddedViewerShellProps) {
  const store = useShellStore();
  const localRoot = useRef<HTMLDivElement>(null);
  const shellRoot = useShellRoot();
  const root = shellRoot?.elements.root ?? rootRef ?? localRoot;
  const attachRoot = shellRoot?.ref;
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      if (attachRoot) attachRoot(element);
      else root.current = element;
      if (rootRef) rootRef.current = element;
    },
    [attachRoot, root, rootRef],
  );
  const mainFragment = useShellFragment("mb-main");
  const statusId = useShellIdentifier("mb-status");
  usePanelBounds(root);
  useShellBindings(root, store);
  const { panelWidth: resizedPanelWidth, ...canvas } = useCanvasLayoutParts();
  // The host's tabs reach the right panel in the main region and the dock.
  // While the store's tab is a host tab that the host gives, the right panel
  // shows it, and the root gives the panel that tab's width.
  const hostTabs = slots?.hostTabs ?? NO_HOST_TABS;
  return (
    <HostTabsProvider tabs={hostTabs}>
      <EmbeddedLayout
        announcement={store.state.announcement}
        {...canvas}
        colorScheme={store.state.selection.colorScheme}
        panelWidth={hostTabWidth(store.state.panelTab, hostTabs)}
        resizedPanelWidth={resizedPanelWidth}
        resizing={shellRoot?.resizing}
        slotRef={shellRoot?.elements.slots.ref}
        emptyStateShown={
          store.state.route.view.kind === "home" &&
          slots?.emptyState !== undefined
        }
        labelLayer={inspection}
        main={
          <ChangesStartProvider content={slots?.changesStart}>
            <StatusEndProvider content={slots?.statusEnd}>
              <ShellMain
                catalogue={store.catalogue}
                context={store.context}
                view={store.state.route.view}
              />
            </StatusEndProvider>
          </ChangesStartProvider>
        }
        mainHref={mainFragment}
        markerLayer={
          <ShellFrameMarkerLayer
            markers={markers}
            {...(onError ? { onError } : {})}
            {...(onMarkerChange ? { onMarkerChange } : {})}
          />
        }
        navigation={<CatalogueNav context={store.context} />}
        onClick={store.onShellClick}
        onKeyDown={store.onShellKeyDown}
        ref={ref}
        slots={slots}
        statusId={statusId}
        theme={normalizeTheme(theme)}
        topBar={(host) => <TopBar catalogue={store.catalogue} host={host} />}
      />
    </HostTabsProvider>
  );
}
