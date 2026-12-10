/** Shell-scoped React state for standalone and application-owned roots. */

import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import type { FrameAdapter } from "@mokly/frame";
import type { CatalogueReadModel, EntryDetailV4 } from "@mokly/model";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import {
  ComparisonEnvironmentProvider,
  type ComparisonEnvironment,
} from "./comparison_context.js";
import { ComparisonModeProvider } from "./comparison_mode.js";
import type { ShellContext } from "./context.js";
import { initialSnapshot } from "./data_commit.js";
import { ShellDataBoundary } from "./data_context.js";
import type { ShellDataSource } from "./data_source.js";
import { useShellDataStore } from "./data_store.js";
import { DisplaySelection } from "./display_context.js";
import { ShellFrameEventRouter } from "./frame_event_router.js";
import { ShellFrameRegistryProvider } from "./frame_registry.js";
import { catalogueNavSections } from "./nav_model.js";
import { shellContext } from "./projection.js";
import { ShellRootProvider } from "./root_context.js";
import type { ShellRoute } from "./routes.js";
import { shellStore } from "./store_actions.js";
import { useShellBrowser } from "./store_browser.js";
import { ShellStoreBoundary, type ShellStore } from "./store_context.js";
import { withFilterSelection } from "./store_filters.js";
import { type EmbeddedShellEnvironment, useShellHost } from "./store_host.js";
import { hostRoute, withHostSnapshot } from "./store_host_routes.js";
import { createInitialShellState } from "./store_initial.js";
import {
  usePanelTabControl,
  withNamedPanelTab,
  type PanelTabControl,
} from "./store_panel_tab.js";
import { useStableShellContext } from "./store_projection.js";
import type { ShellInitialState, ShellState } from "./store_state.js";
import { WorkspaceProvider } from "./workspace_context.js";

interface ShellStoreProviderProps {
  children: ReactNode;
  comparisonEnvironment?: ComparisonEnvironment;
  /** Route-independent values: the embedded flag and the starting theme. */
  context: Pick<ShellContext, "embedded" | "theme">;
  embeddedHost?: EmbeddedShellEnvironment;
  frameAdapter?: FrameAdapter;
  frameBaseUrl?: string | URL;
  previewAdapter?: FrameAdapter;
  /** The validated index the shell starts from. */
  index: CatalogueReadModel;
  /** Details already held before the first render. */
  initialDetails?: readonly (readonly [DetailRequest, EntryDetailV4])[];
  initialState?: ShellInitialState;
  interactive: boolean;
  onLiveDeploymentChanged?: (selection: ViewerSelection) => void;
  onAppearanceRoute?:
    ((scheme: "dark" | "light" | undefined) => void) | undefined;
  onVersionError?: (error: MoklyVersionError) => void;
  /** A host's part in the right panel's tab; absent, the shell keeps it. */
  panelTab?: PanelTabControl | undefined;
  /** The detail and live transports; absent, the shell renders the index only. */
  source?: ShellDataSource;
  /** The route the shell starts on, resolved in the starting catalogue. */
  route: (catalogue: Catalogue) => ShellRoute;
}

/** Provide one state owner to a complete shell tree. */
export function ShellStoreProvider(props: ShellStoreProviderProps) {
  return (
    <ShellRootProvider>
      <ShellStoreContents {...props} />
    </ShellRootProvider>
  );
}

function ShellStoreContents({
  children,
  comparisonEnvironment,
  context,
  embeddedHost,
  frameAdapter,
  frameBaseUrl,
  index,
  initialDetails,
  initialState,
  interactive,
  onLiveDeploymentChanged,
  onVersionError,
  onAppearanceRoute,
  panelTab,
  previewAdapter,
  route,
  source,
}: ShellStoreProviderProps) {
  const [initial] = useState(() => initialSnapshot(index, initialDetails));
  const [kept, setState] = useState(() =>
    initialShellState(
      initial.catalogue,
      {
        ...context,
        ...shellContext(
          initial.catalogue.publicModel,
          defaultSelectionOf(initialState),
        ),
      },
      route(initial.catalogue),
      initialState,
      embeddedHost,
    ),
  );
  const state = withNamedPanelTab(kept, panelTab);
  usePanelTabControl(state.panelTab, setState, panelTab);
  const stateRef = useRef(state);
  stateRef.current = state;
  const data = useShellDataStore({
    initial,
    interactive,
    liveHost: embeddedHost?.live === true,
    onLiveDeploymentChanged,
    onVersionError,
    setState,
    source,
    state,
    stateRef,
  });
  const activeCatalogue = data.snapshot.catalogue;
  const model = activeCatalogue.publicModel;
  const { screenPath, snapshotId } = state.selection;
  const projectedContext = useMemo(
    () => ({
      ...shellContext(model, {
        screenPath,
        ...(snapshotId === undefined ? {} : { snapshotId }),
      }),
      ...context,
    }),
    [context.embedded, context.theme, model, screenPath, snapshotId],
  );
  const activeContext = useStableShellContext(projectedContext);
  const sections = catalogueNavSections(activeCatalogue);
  const browser = useShellBrowser({
    onAppearanceRoute,
    catalogue: activeCatalogue,
    context: activeContext,
    interactive: interactive && !embeddedHost,
    sections,
    setState,
    state,
  });
  const host = useShellHost({
    catalogue: activeCatalogue,
    context: activeContext,
    ...(embeddedHost ? { environment: embeddedHost } : {}),
    interactive,
    sections,
    setState,
    state,
  });
  const projectedRuntime = useMemo(
    () => currentContext(activeContext, state),
    [activeContext, state.changesStatus, state.route],
  );
  const runtimeContext = useStableShellContext(projectedRuntime);
  const store = shellStore({
    catalogue: activeCatalogue,
    context: runtimeContext,
    embedded: activeContext.embedded === true,
    interactive,
    navigation: embeddedHost ? host : browser,
    panelTab,
    propose: host.select,
    sections,
    setState,
    state,
    stateRef,
  });
  const hostEvents = embeddedHost?.events();
  return (
    <ShellStoreBoundary value={store}>
      <ShellDataBoundary store={data}>
        <ComparisonEnvironmentProvider
          {...(comparisonEnvironment
            ? { environment: comparisonEnvironment }
            : {})}
        >
          <ShellFrameRegistryProvider
            {...(frameAdapter ? { adapter: frameAdapter } : {})}
            {...(frameBaseUrl ? { baseUrl: frameBaseUrl } : {})}
            {...(previewAdapter ? { previewAdapter } : {})}
            {...(comparisonEnvironment
              ? { readEnvironment: comparisonEnvironment }
              : {})}
            credentials={context.embedded ? "omit" : "same-origin"}
            hostListens={Boolean(
              hostEvents?.onInstanceHover || hostEvents?.onInstanceClick,
            )}
          >
            <DisplaySelection.Provider value={state.selection}>
              <ShellFrameEventRouter />
              <ComparisonModeProvider>
                <WorkspaceProvider>{children}</WorkspaceProvider>
              </ComparisonModeProvider>
            </DisplaySelection.Provider>
          </ShellFrameRegistryProvider>
        </ComparisonEnvironmentProvider>
      </ShellDataBoundary>
    </ShellStoreBoundary>
  );
}

function defaultSelectionOf(
  initialState: ShellInitialState | undefined,
): ViewerSelection {
  return {
    screenPath: null,
    view: "all",
    viewport: "both",
    colorScheme: initialState?.colorScheme ?? "light",
    search: "",
    tags: [],
  };
}

function initialShellState(
  catalogue: Catalogue,
  context: ShellContext,
  route: ShellRoute,
  initialState: ShellInitialState | undefined,
  embeddedHost: EmbeddedShellEnvironment | undefined,
): ShellState {
  const state = createInitialShellState(
    catalogue,
    context,
    route,
    initialState,
  );
  if (!embeddedHost) return state;
  const hosted = hostRoute(
    catalogue,
    embeddedHost.selection,
    undefined,
    embeddedHost.live,
  );
  return {
    ...withFilterSelection(
      state,
      withHostSnapshot(embeddedHost.selection, hosted.snapshot),
    ),
    comparisonIntent: hosted.comparison === "side",
    route: hosted,
  };
}

/** Project mutable route identity into the context consumed by shell children. */
export function currentContext(
  context: ShellContext,
  state: ShellStore["state"],
) {
  const {
    activeId: _activeId,
    changesStatus: _changesStatus,
    fragment: _fragment,
    snapshotId: _snapshotId,
    ...stable
  } = context;
  const activeId =
    state.route.view.kind === "target"
      ? state.route.view.target.entry.path
      : undefined;
  return {
    ...stable,
    ...(activeId ? { activeId } : {}),
    ...(state.changesStatus ? { changesStatus: state.changesStatus } : {}),
    ...(state.route.fragment ? { fragment: state.route.fragment } : {}),
    ...(state.route.snapshot ? { snapshotId: state.route.snapshot } : {}),
  };
}
