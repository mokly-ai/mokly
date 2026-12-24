/** Validated public viewer composition over the shared React shell. */

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MutableRefObject,
  type RefObject,
} from "react";

import { temporaryPostMessageAdapter } from "@mokly/frame/internal";
import { RootState } from "@mokly/ui/shell-layout";

import { shellCatalogueModel } from "../catalogue/shell_model.js";
import { DeploymentChangedError } from "../catalogue/sources.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import { EntryUnavailableError, viewerFailures } from "../host/failures.js";
import type {
  ViewerEvents,
  ViewerHostTab,
  ViewerPanelTab,
  ViewerSelection,
  ViewerTheme,
} from "../host/types.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import type { EmbeddedKeyState } from "../shell/embedded_key_state.js";
import { EmbeddedViewerShell } from "../shell/embedded_viewer.js";
import type { HostSlotLayout } from "../shell/host_content.js";
import { panelTabOf } from "../shell/host_tab.js";
import { ShellIdentifierProvider } from "../shell/identifier_context.js";
import type { LiveViewerResume } from "../shell/live_selection.js";
import {
  defaultSelection,
  normalizeSelection,
  readSelection,
  UnavailableSelectionError,
} from "../shell/selection.js";
import { ShellStoreProvider } from "../shell/store.js";
import { hostRoute } from "../shell/store_host_routes.js";
import { viewRoute } from "../shell/store_initial.js";
import type { PanelTabControl } from "../shell/store_panel_tab.js";

import {
  embeddedReads,
  viewerComparisonEnvironment,
  viewerShellEnvironment,
} from "./environment.js";
import { ViewerHostBridge } from "./host_bridge.js";
import type {
  RouteRequests,
  ShownSource,
  SourceEvents,
} from "./shown_source.js";

interface ReadyProps {
  callbacks: RefObject<ViewerEvents>;
  defaultSelection: Partial<ViewerSelection> | undefined;
  embeddedKeys: EmbeddedKeyState;
  hostTabs: readonly ViewerHostTab[] | undefined;
  onLiveDeploymentChanged(resume: LiveViewerResume): void;
  onVersionError(error: MoklyVersionError): void;
  panelTab: ViewerPanelTab | undefined;
  bridgeOwner: object;
  identifierPrefix: string;
  replaced: () => boolean;
  /** Receives the detail requests of the shown route, while the shell is mounted. */
  routeRequests: MutableRefObject<RouteRequests | undefined>;
  /** The mounted viewer's Scroll together choice, kept across sources. */
  scrollTogether: ScrollTogetherPreference;
  selection: ViewerSelection | undefined;
  /** The source on the stage; a new one replaces it in the same shell. */
  shown: ShownSource;
  slotLayout: HostSlotLayout;
  sourceEvents: MutableRefObject<SourceEvents>;
  theme: ViewerTheme;
  /**
   * Whether the host hears instance hovers or clicks. The memoized viewer
   * renders again when it changes, so the shell reads the host's events
   * again and loads the element maps that those events name.
   */
  hostListens: boolean;
  /**
   * Whether the host takes the search keys. The memoized viewer renders
   * again when it changes, so the shell reads the host's events again.
   */
  hostSearches: boolean;
}

const subscribeBrowser = () => () => undefined;
const browserSnapshot = () => true;
const serverSnapshot = () => false;

/** Validate host props before React constructs an interactive runtime. */
export const ReadyViewer = memo(function ReadyViewer(props: ReadyProps) {
  const [defaults] = useState(props.defaultSelection);
  const { loaded, live, resume } = props.shown.source;
  const model = useMemo(
    () => shellCatalogueModel(loaded.index, new Map()),
    [loaded.index],
  );
  // A later source keeps the shell, whose route then shows what it lacks.
  const [first] = useState(props.shown.source);
  const later = props.shown.source !== first;
  const normalized = useMemo(() => {
    const selection = props.selection ??
      resume?.selection ?? { ...defaultSelection, ...defaults };
    try {
      if (live) return readSelection(selection);
      try {
        return normalizeSelection(model, selection);
      } catch (error) {
        if (later && error instanceof UnavailableSelectionError)
          return readSelection(selection);
        throw error;
      }
    } catch (error) {
      // Other errors come from the catalogue, so the catcher shows its failure.
      if (error instanceof UnavailableSelectionError) return undefined;
      throw error;
    }
  }, [model, live, later, resume, props.selection, defaults]);
  const reported = useRef(false);
  const { callbacks } = props;
  useEffect(() => {
    if (normalized) reported.current = false;
    else if (!reported.current) {
      reported.current = true;
      callbacks.current.onError?.({
        code: "selection",
        message: "The requested catalogue selection is unavailable.",
      });
    }
  }, [callbacks, normalized]);
  if (!normalized)
    return (
      <RootState
        root={{ kind: "embedded", theme: props.theme }}
        state="unavailable"
      />
    );
  return <MountedViewer {...props} normalized={normalized} />;
});

function MountedViewer(
  props: ReadyProps & {
    normalized: ViewerSelection;
  },
) {
  const root = useRef<HTMLDivElement>(null);
  const navigationEnd = useRef<(() => void) | undefined>(undefined);
  const { callbacks, shown } = props;
  const { source: shownSource } = shown;
  const {
    data: source,
    live: liveSource,
    loaded,
    props: sourceProps,
  } = shownSource;
  const [report] = useState(() =>
    viewerFailures(
      () => callbacks.current,
      () => root.current !== null,
    ),
  );
  const [replacedDeployment] = useState(() => new DeploymentChangedError());
  // One failure object, so another deployment emits `onError` once.
  props.sourceEvents.current = {
    deploymentChanged: () => report(replacedDeployment, "catalogue"),
    detailFailed: () => report(new EntryUnavailableError(), "catalogue"),
  };
  const [initial] = useState(props.normalized);
  const interactive = useSyncExternalStore(
    subscribeBrowser,
    browserSnapshot,
    serverSnapshot,
  );
  const frameOrigin = source.live ? liveSource?.origin : undefined;
  const previewAdapter = useMemo(
    () =>
      interactive && frameOrigin && frameOrigin !== window.location.origin
        ? temporaryPostMessageAdapter({ frameOrigin })
        : undefined,
    [frameOrigin, interactive],
  );
  const environment = useMemo(
    () =>
      viewerShellEnvironment(
        loaded,
        props.normalized,
        props.selection !== undefined,
        () => callbacks.current,
        () => navigationEnd.current?.(),
        liveSource !== undefined,
        shownSource.resume,
      ),
    [
      callbacks,
      loaded,
      props.normalized,
      shownSource.resume,
      props.selection !== undefined,
      liveSource !== undefined,
    ],
  );
  // The host's value names a tab of the panel, by a host tab's id, and the
  // panel's tab is the value that the host hears.
  const hostTabs = props.hostTabs;
  const hostTabIds = JSON.stringify(hostTabs?.map(({ id }) => id) ?? []);
  const panelTab = useMemo<PanelTabControl>(
    () => ({
      named:
        props.panelTab === undefined
          ? undefined
          : panelTabOf(props.panelTab, hostTabs ?? []),
      onChange: (tab) => callbacks.current.onPanelTabChange?.(tab),
    }),
    [callbacks, props.panelTab, hostTabIds],
  );
  const comparisonEnvironment = useMemo(
    () =>
      viewerComparisonEnvironment(loaded, {
        loadDeployment: source.loadDeployment,
        live: source.live !== undefined,
        liveReads: liveSource
          ? embeddedReads(loaded.root, () => {
              const current = sourceProps.current;
              return "live" in current ? current.transport : undefined;
            })
          : undefined,
        reportError: (error) => {
          report(error, "comparison");
        },
        scrollTogether: props.scrollTogether,
        deploymentChanged: () => report(replacedDeployment, "catalogue"),
        getTransport: () => sourceProps.current.transport,
      }),
    [
      liveSource?.origin,
      loaded,
      props.scrollTogether,
      replacedDeployment,
      report,
      source,
      sourceProps,
    ],
  );
  return (
    <ShellIdentifierProvider prefix={props.identifierPrefix}>
      <ShellStoreProvider
        comparisonEnvironment={comparisonEnvironment}
        context={{ embedded: true, theme: props.theme }}
        embeddedHost={environment}
        embeddedKeys={props.embeddedKeys}
        frameAdapter={shownSource.adapter}
        frameBaseUrl={loaded.root}
        {...(previewAdapter ? { previewAdapter } : {})}
        index={loaded.index}
        interactive={interactive}
        {...(source.live
          ? { onLiveDeploymentChanged: props.onLiveDeploymentChanged }
          : {})}
        onVersionError={props.onVersionError}
        panelTab={panelTab}
        routeRequests={props.routeRequests}
        route={(catalogue) =>
          viewRoute(
            catalogue,
            hostRoute(catalogue, initial).view,
            initial.snapshotId,
          )
        }
        source={source}
        sourceDetails={shown.details}
      >
        <EmbeddedViewerShell
          callbacks={callbacks}
          hostTabs={hostTabs}
          inspection={
            interactive ? (
              <ViewerHostBridge
                callbacks={callbacks}
                failureOwner={props.bridgeOwner}
                navigationEnd={navigationEnd}
                replaced={props.replaced}
                root={root}
              />
            ) : undefined
          }
          rootRef={root}
          slotLayout={props.slotLayout}
          theme={props.theme}
        />
      </ShellStoreProvider>
    </ShellIdentifierProvider>
  );
}
