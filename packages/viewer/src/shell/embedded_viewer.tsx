/** Shared React-owned shell layout for embedded viewer roots. */

import { useCallback, useContext, useRef } from "react";
import type { ReactNode, RefObject } from "react";

import { EmbeddedLayout } from "@mokly/ui/embedded-layout";

import type {
  MarkerState,
  ViewerError,
  ViewerEvents,
  ViewerHostTab,
  ViewerTheme,
} from "../host/types.js";

import { ChangesStartProvider } from "./changes_start.js";
import { useRouteDelivery } from "./data_context.js";
import { ShellFrameMarkerLayer } from "./frame_marker_layer.js";
import {
  changesStartOutlet,
  HostMarkers,
  statusEndOutlet,
  useLayoutSlots,
  type HostSlotLayout,
} from "./host_content.js";
import { HostTabsProvider } from "./host_tab.js";
import { useShellFragment, useShellIdentifier } from "./identifier_context.js";
import { missingViewCause } from "./marker_cause.js";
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
  callbacks?: RefObject<ViewerEvents>;
  hostTabs?: readonly ViewerHostTab[] | undefined;
  inspection?: ReactNode;
  rootRef?: RefObject<HTMLDivElement | null>;
  slotLayout?: HostSlotLayout;
  theme?: ViewerTheme;
}

function EmbeddedMarkers({
  callbacks,
}: Pick<EmbeddedViewerShellProps, "callbacks">) {
  const markers = useContext(HostMarkers);
  const store = useShellStore();
  const delivery = useRouteDelivery();
  const onError = useCallback(
    (error: ViewerError) => callbacks?.current.onError?.(error),
    [callbacks],
  );
  const onMarkerChange = useCallback(
    (states: readonly MarkerState[]) =>
      callbacks?.current.onMarkerChange?.(states),
    [callbacks],
  );
  return (
    <ShellFrameMarkerLayer
      markers={markers}
      missingView={missingViewCause(
        store.catalogue,
        store.state.route.view,
        delivery,
      )}
      onError={onError}
      onMarkerChange={onMarkerChange}
    />
  );
}

/** Render the actual shell components while preserving ordinary host slots. */
export function EmbeddedViewerShell({
  callbacks,
  hostTabs = NO_HOST_TABS,
  inspection,
  rootRef,
  slotLayout,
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
  const keydown = useShellBindings(root, store);
  const { panelWidth: resizedPanelWidth, ...canvas } = useCanvasLayoutParts();
  const slots = useLayoutSlots(slotLayout);
  return (
    <HostTabsProvider tabs={hostTabs}>
      <EmbeddedLayout
        announcement={store.state.announcement}
        {...canvas}
        colorScheme={store.state.selection.colorScheme}
        resizedPanelWidth={resizedPanelWidth}
        resizing={shellRoot?.resizing}
        slotRef={shellRoot?.elements.slots.ref}
        emptyStateShown={
          store.state.route.view.kind === "home" &&
          slotLayout?.emptyState === true
        }
        labelLayer={inspection}
        main={
          <ChangesStartProvider
            content={
              slotLayout?.changesStart ? changesStartOutlet() : undefined
            }
          >
            <StatusEndProvider
              content={slotLayout?.statusEnd ? statusEndOutlet() : undefined}
            >
              <ShellMain
                catalogue={store.catalogue}
                context={store.context}
                view={store.state.route.view}
              />
            </StatusEndProvider>
          </ChangesStartProvider>
        }
        mainHref={mainFragment}
        markerLayer={<EmbeddedMarkers {...(callbacks ? { callbacks } : {})} />}
        navigation={<CatalogueNav context={store.context} />}
        onClick={store.onShellClick}
        onKeyDown={(event) => {
          if (
            event.target instanceof Node &&
            event.currentTarget.contains(event.target)
          )
            keydown(event.nativeEvent);
        }}
        ref={ref}
        slots={slots}
        statusId={statusId}
        theme={normalizeTheme(theme)}
        topBar={(host) => <TopBar host={host} />}
      />
    </HostTabsProvider>
  );
}
