/** Validated public viewer composition over the shared React shell. */

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";

import { temporaryPostMessageAdapter } from "@mokly/frame/internal";
import { RootState } from "@mokly/ui/shell-layout";

import { shellCatalogueModel } from "../catalogue/shell_model.js";
import {
  DeploymentChangedError,
  type DetailSource,
  type IndexSource,
  type LoadedIndex,
} from "../catalogue/sources.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import { EntryUnavailableError, viewerFailures } from "../host/failures.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type {
  MoklyLiveViewerProps,
  MoklyViewerProps,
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
import { embeddedDataSource } from "./index_source.js";

interface ReadyProps {
  callbacks: RefObject<ViewerEvents>;
  defaultSelection: Partial<ViewerSelection> | undefined;
  detail: DetailSource | undefined;
  embeddedKeys: EmbeddedKeyState;
  hostTabs: readonly ViewerHostTab[] | undefined;
  index: IndexSource;
  loaded: LoadedIndex;
  liveSource: ViewerLiveSource | undefined;
  onLiveDeploymentChanged(resume: LiveViewerResume): void;
  onVersionError(error: MoklyVersionError): void;
  panelTab: ViewerPanelTab | undefined;
  adapter: NonNullable<MoklyViewerProps["frameAdapter"]>;
  bridgeOwner: object;
  identifierPrefix: string;
  replaced: () => boolean;
  retained: LiveViewerResume | undefined;
  /** The mounted viewer's Scroll together choice, kept across sources. */
  scrollTogether: ScrollTogetherPreference;
  selection: ViewerSelection | undefined;
  slotLayout: HostSlotLayout;
  sourceProps: RefObject<MoklyViewerProps | MoklyLiveViewerProps>;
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
  const model = useMemo(
    () => shellCatalogueModel(props.loaded.index, new Map()),
    [props.loaded.index],
  );
  const normalized = useMemo(() => {
    try {
      const selection = props.selection ??
        props.retained?.selection ?? { ...defaultSelection, ...defaults };
      return props.liveSource
        ? readSelection(selection)
        : normalizeSelection(model, selection);
    } catch (error) {
      // Other errors come from the catalogue, so the catcher shows its failure.
      if (error instanceof UnavailableSelectionError) return undefined;
      throw error;
    }
  }, [model, props.liveSource, props.retained, props.selection, defaults]);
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
  const { callbacks, sourceProps } = props;
  const [report] = useState(() =>
    viewerFailures(
      () => callbacks.current,
      () => root.current !== null,
    ),
  );
  const [replacedDeployment] = useState(() => new DeploymentChangedError());
  const [initial] = useState(props.normalized);
  const [source] = useState(() => {
    // One failure object, so another deployment emits `onError` once.
    return embeddedDataSource(
      props.index,
      props.loaded,
      props.detail,
      {
        deploymentChanged: () => report(replacedDeployment, "catalogue"),
        detailFailed: () => report(new EntryUnavailableError(), "catalogue"),
      },
      {
        getTransport: () => {
          const current = sourceProps.current;
          return "live" in current ? current.transport : undefined;
        },
        ...(props.liveSource ? { live: props.liveSource } : {}),
      },
    );
  });
  const interactive = useSyncExternalStore(
    subscribeBrowser,
    browserSnapshot,
    serverSnapshot,
  );
  const frameOrigin = source.live ? props.liveSource?.origin : undefined;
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
        props.loaded,
        props.normalized,
        props.selection !== undefined,
        () => callbacks.current,
        () => navigationEnd.current?.(),
        props.liveSource !== undefined,
        props.retained,
      ),
    [
      callbacks,
      props.loaded,
      props.normalized,
      props.retained,
      props.selection !== undefined,
      props.liveSource !== undefined,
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
      viewerComparisonEnvironment(props.loaded, {
        loadDeployment: source.loadDeployment,
        live: source.live !== undefined,
        liveReads: props.liveSource
          ? embeddedReads(props.loaded.root, () => {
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
      props.liveSource?.origin,
      props.loaded,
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
        frameAdapter={props.adapter}
        frameBaseUrl={props.loaded.root}
        {...(previewAdapter ? { previewAdapter } : {})}
        index={props.loaded.index}
        interactive={interactive}
        {...(source.live
          ? { onLiveDeploymentChanged: props.onLiveDeploymentChanged }
          : {})}
        onVersionError={props.onVersionError}
        panelTab={panelTab}
        route={(catalogue) =>
          viewRoute(
            catalogue,
            hostRoute(catalogue, initial).view,
            initial.snapshotId,
          )
        }
        source={source}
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
