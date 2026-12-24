/** Shell-scoped React state for standalone and application-owned roots. */

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject, ReactNode } from "react";

import type { FrameAdapter } from "@mokly/frame";
import type { CatalogueReadModel, EntryDetailV6 } from "@mokly/model";

import type { DetailRequest } from "../catalogue/detail_fences.js";
import type { HeldDetailFile } from "../catalogue/held_details.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import type { ViewerSelection } from "../host/types.js";

import type { Catalogue } from "./catalogue.js";
import {
  ComparisonEnvironmentProvider,
  type ComparisonEnvironment,
} from "./comparison_context.js";
import { ComparisonModeProvider } from "./comparison_mode.js";
import type { ComparisonMode } from "./comparison_presentation.js";
import type { ShellContext } from "./context.js";
import { initialSnapshot, shellStateForSource } from "./data_commit.js";
import { ShellDataBoundary } from "./data_context.js";
import { routeDetailRequests } from "./data_requests.js";
import type { ShellDataSource } from "./data_source.js";
import { useShellDataStore } from "./data_store.js";
import { DisplaySelection } from "./display_context.js";
import type { EmbeddedKeyState } from "./embedded_key_state.js";
import { ShellFrameEventRouter } from "./frame_event_router.js";
import { ShellFrameRegistryProvider } from "./frame_registry.js";
import type { LiveViewerResume } from "./live_selection.js";
import { catalogueNavSections } from "./nav_model.js";
import { shellContext } from "./projection.js";
import { ShellRootProvider } from "./root_context.js";
import type { ShellRoute } from "./routes.js";
import { SearchKeyHostContext } from "./search_key_host.js";
import { ShellKeysProvider } from "./shell_key_sheet.js";
import { shellStore } from "./store_actions.js";
import { useShellBrowser } from "./store_browser.js";
import { ShellStoreBoundary, type ShellStore } from "./store_context.js";
import { type EmbeddedShellEnvironment, useShellHost } from "./store_host.js";
import { initialShellState } from "./store_initial.js";
import {
  usePanelTabControl,
  withNamedPanelTab,
  type PanelTabControl,
} from "./store_panel_tab.js";
import { useStableShellContext } from "./store_projection.js";
import type { ShellInitialState } from "./store_state.js";
import { WorkspaceProvider } from "./workspace_context.js";

interface ShellStoreProviderProps {
  children: ReactNode;
  comparisonEnvironment?: ComparisonEnvironment;
  /** Route-independent values: the embedded flag and the starting theme. */
  context: Pick<ShellContext, "embedded" | "theme">;
  embeddedHost?: EmbeddedShellEnvironment;
  embeddedKeys?: EmbeddedKeyState;
  frameAdapter?: FrameAdapter;
  frameBaseUrl?: string | URL;
  previewAdapter?: FrameAdapter;
  /** The validated index the shell starts from. */
  index: CatalogueReadModel;
  /** Details already held before the first render. */
  initialDetails?: readonly (readonly [DetailRequest, EntryDetailV6])[];
  initialState?: ShellInitialState;
  interactive: boolean;
  onLiveDeploymentChanged?: (resume: LiveViewerResume) => void;
  onVersionError?: (error: MoklyVersionError) => void;
  /** A host's part in the right panel's tab; absent, the shell keeps it. */
  panelTab?: PanelTabControl | undefined;
  /**
   * The detail and live transports; absent, the shell renders the index only.
   * A new source replaces the data in place, with `index` and
   * `sourceDetails`, and the shell keeps its state.
   */
  source?: ShellDataSource;
  /** Details of `index` that were accepted before `source` replaced another. */
  sourceDetails?: readonly HeldDetailFile[];
  /** Receives the detail requests of the shown route while the shell is mounted. */
  routeRequests?: MutableRefObject<
    ((index: CatalogueReadModel) => readonly DetailRequest[]) | undefined
  >;
  /** The route the shell starts on, resolved in the starting catalogue. */
  route: (catalogue: Catalogue) => ShellRoute;
}

/** Provide one state owner to a complete shell tree. */
export function ShellStoreProvider(props: ShellStoreProviderProps) {
  return (
    <ShellRootProvider>
      <ShellKeysProvider
        embedded={props.context.embedded ?? false}
        embeddedKeys={props.embeddedKeys}
      >
        <ShellStoreContents {...props} />
      </ShellKeysProvider>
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
  panelTab,
  previewAdapter,
  route,
  routeRequests,
  source,
  sourceDetails,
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
  const comparisonMode = useRef<ComparisonMode>("current");
  stateRef.current = state;
  const live = embeddedHost?.live === true;
  const data = useShellDataStore({
    initial,
    index,
    details: sourceDetails,
    sourceState: (current, catalogue) =>
      shellStateForSource(
        current,
        catalogue,
        live,
        current.comparisonIntent
          ? (current.resumedComparison ?? "side")
          : comparisonMode.current,
      ),
    interactive,
    comparisonMode,
    onLiveDeploymentChanged,
    onVersionError,
    setState,
    source,
    state,
    stateRef,
  });
  useLayoutEffect(() => {
    if (!routeRequests) return;
    const requests = (installed: CatalogueReadModel) =>
      routeDetailRequests(installed, stateRef.current.route);
    routeRequests.current = requests;
    return () => {
      if (routeRequests.current === requests) routeRequests.current = undefined;
    };
  }, [routeRequests]);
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
    catalogue: activeCatalogue,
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
  const takesSearch = hostEvents?.onSearchKey !== undefined;
  const searchKeyHost = useMemo(
    () =>
      takesSearch ? () => embeddedHost?.events().onSearchKey?.() : undefined,
    [embeddedHost, takesSearch],
  );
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
            hostListens={Boolean(
              hostEvents?.onInstanceHover || hostEvents?.onInstanceClick,
            )}
          >
            <DisplaySelection.Provider value={state.selection}>
              <ShellFrameEventRouter />
              <ComparisonModeProvider
                {...(embeddedHost ? { modeRef: comparisonMode } : {})}
              >
                <SearchKeyHostContext.Provider value={searchKeyHost}>
                  <WorkspaceProvider>{children}</WorkspaceProvider>
                </SearchKeyHostContext.Provider>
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
