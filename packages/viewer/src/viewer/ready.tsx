/** Validated public viewer composition over the shared React shell. */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { temporaryPostMessageAdapter } from "@mokly/frame/internal";
import { RootState } from "@mokly/ui/shell-layout";

import { shellCatalogueModel } from "../catalogue/shell_model.js";
import {
  DeploymentChangedError,
  type LoadedIndex,
} from "../catalogue/sources.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import { EntryUnavailableError, viewerFailures } from "../host/failures.js";
import type { ViewerLiveSource } from "../host/live_source.js";
import type {
  MoklyLiveViewerProps,
  MoklyViewerProps,
  ViewerSelection,
} from "../host/types.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import { EmbeddedViewerShell } from "../shell/embedded_viewer.js";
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
import { normalizeTheme } from "../shell/theme.js";

import {
  embeddedReads,
  viewerComparisonEnvironment,
  viewerShellEnvironment,
} from "./environment.js";
import { ViewerHostBridge } from "./host_bridge.js";
import { embeddedDataSource } from "./index_source.js";

type ReadyProps = (MoklyViewerProps | MoklyLiveViewerProps) & {
  loaded: LoadedIndex;
  liveSource: ViewerLiveSource | undefined;
  onLiveDeploymentChanged(resume: LiveViewerResume): void;
  onVersionError(error: MoklyVersionError): void;
  adapter: NonNullable<MoklyViewerProps["frameAdapter"]>;
  bridgeOwner: object;
  identifierPrefix: string;
  replaced: () => boolean;
  retained: LiveViewerResume | undefined;
  /** The mounted viewer's Scroll together choice, kept across sources. */
  scrollTogether: ScrollTogetherPreference;
};

const subscribeBrowser = () => () => undefined;
const browserSnapshot = () => true;
const serverSnapshot = () => false;

/** Validate host props before React constructs an interactive runtime. */
export function ReadyViewer(props: ReadyProps) {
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
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    if (normalized) reported.current = false;
    else if (!reported.current) {
      reported.current = true;
      callbacks.current.onError?.({
        code: "selection",
        message: "The requested catalogue selection is unavailable.",
      });
    }
  }, [normalized]);
  if (!normalized)
    return (
      <RootState
        root={{ kind: "embedded", theme: normalizeTheme(props.theme) }}
        state="unavailable"
      />
    );
  return <MountedViewer {...props} normalized={normalized} />;
}

function MountedViewer(
  props: ReadyProps & {
    normalized: ViewerSelection;
  },
) {
  const root = useRef<HTMLDivElement>(null);
  const navigationEnd = useRef<(() => void) | undefined>(undefined);
  const callbacks = useRef(props);
  callbacks.current = props;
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
          const current = callbacks.current;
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
      props.loaded,
      props.normalized,
      props.retained,
      props.selection !== undefined,
      props.liveSource !== undefined,
    ],
  );
  // The host's value names a tab of the panel, by a host tab's id, and the
  // panel's tab is the value that the host hears.
  const hostTabs = props.slots?.hostTabs;
  const hostTabIds = JSON.stringify(hostTabs?.map(({ id }) => id) ?? []);
  const panelTab = useMemo<PanelTabControl>(
    () => ({
      named:
        props.panelTab === undefined
          ? undefined
          : panelTabOf(props.panelTab, hostTabs ?? []),
      onChange: (tab) => callbacks.current.onPanelTabChange?.(tab),
    }),
    [props.panelTab, hostTabIds],
  );
  const comparisonEnvironment = useMemo(
    () =>
      viewerComparisonEnvironment(props.loaded, {
        loadDeployment: source.loadDeployment,
        live: source.live !== undefined,
        liveReads: props.liveSource
          ? embeddedReads(props.loaded.root, () => {
              const current = callbacks.current;
              return "live" in current ? current.transport : undefined;
            })
          : undefined,
        reportError: (error) => {
          report(error, "comparison");
        },
        scrollTogether: props.scrollTogether,
        deploymentChanged: () => report(replacedDeployment, "catalogue"),
        getTransport: () => callbacks.current.transport,
      }),
    [
      props.liveSource?.origin,
      props.loaded,
      props.scrollTogether,
      replacedDeployment,
      report,
      source,
    ],
  );
  return (
    <ShellIdentifierProvider prefix={props.identifierPrefix}>
      <ShellStoreProvider
        comparisonEnvironment={comparisonEnvironment}
        context={{
          embedded: true,
          ...(props.theme ? { theme: props.theme } : {}),
        }}
        embeddedHost={environment}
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
          inspection={
            interactive ? (
              <ViewerHostBridge
                callbacks={callbacks}
                failureOwner={props.bridgeOwner}
                handleRef={props.ref}
                navigationEnd={navigationEnd}
                replaced={props.replaced}
                root={root}
              />
            ) : undefined
          }
          markers={props.markers ?? []}
          onError={props.onError}
          onMarkerChange={props.onMarkerChange}
          rootRef={root}
          {...(props.theme ? { theme: props.theme } : {})}
          {...(props.slots ? { slots: props.slots } : {})}
        />
      </ShellStoreProvider>
    </ShellIdentifierProvider>
  );
}
