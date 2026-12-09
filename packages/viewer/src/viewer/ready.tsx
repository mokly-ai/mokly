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

import { RootState } from "@mokly/ui/shell-layout";

import { shellCatalogueModel } from "../catalogue/shell_model.js";
import type {
  DetailSource,
  IndexSource,
  LoadedIndex,
} from "../catalogue/sources.js";
import { DeploymentChangedError } from "../catalogue/sources.js";
import type { MoklyVersionError } from "../catalogue/version_error.js";
import { EntryUnavailableError, viewerFailures } from "../host/failures.js";
import type {
  MoklyViewerProps,
  ViewerEvents,
  ViewerSelection,
  ViewerTheme,
} from "../host/types.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import { EmbeddedViewerShell } from "../shell/embedded_viewer.js";
import type { HostSlotLayout } from "../shell/host_content.js";
import { ShellIdentifierProvider } from "../shell/identifier_context.js";
import {
  defaultSelection,
  normalizeSelection,
  UnavailableSelectionError,
} from "../shell/selection.js";
import { ShellStoreProvider } from "../shell/store.js";
import { hostRoute } from "../shell/store_host_routes.js";
import { viewRoute } from "../shell/store_initial.js";

import {
  viewerComparisonEnvironment,
  viewerShellEnvironment,
} from "./environment.js";
import { ViewerHostBridge } from "./host_bridge.js";
import { embeddedDataSource } from "./index_source.js";

interface ReadyProps {
  callbacks: RefObject<ViewerEvents>;
  defaultSelection: Partial<ViewerSelection> | undefined;
  detail: DetailSource;
  index: IndexSource;
  loaded: LoadedIndex;
  onVersionError(error: MoklyVersionError): void;
  adapter: NonNullable<MoklyViewerProps["frameAdapter"]>;
  bridgeOwner: object;
  identifierPrefix: string;
  replaced: () => boolean;
  /** The mounted viewer's Scroll together choice, kept across sources. */
  scrollTogether: ScrollTogetherPreference;
  selection: ViewerSelection | undefined;
  slotLayout: HostSlotLayout;
  theme: ViewerTheme;
  /** The host's transport for the reads that the viewer makes itself. */
  transport: MoklyViewerProps["transport"];
  /**
   * Whether the host hears instance hovers or clicks. The memoized viewer
   * renders again when it changes, so the shell reads the host's events
   * again and loads the element maps that those events name.
   */
  hostListens: boolean;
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
      return normalizeSelection(
        model,
        props.selection ?? { ...defaultSelection, ...defaults },
      );
    } catch (error) {
      // Other errors come from the catalogue, so the catcher shows its failure.
      if (error instanceof UnavailableSelectionError) return undefined;
      throw error;
    }
  }, [model, props.selection, defaults]);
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
  const { callbacks } = props;
  // Each read takes the latest transport, as each event takes the latest callback.
  const transport = useRef(props.transport);
  transport.current = props.transport;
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
    return embeddedDataSource(props.index, props.loaded, props.detail, {
      deploymentChanged: () => report(replacedDeployment, "catalogue"),
      detailFailed: () => report(new EntryUnavailableError(), "catalogue"),
    });
  });
  const interactive = useSyncExternalStore(
    subscribeBrowser,
    browserSnapshot,
    serverSnapshot,
  );
  const environment = useMemo(
    () =>
      viewerShellEnvironment(
        props.loaded,
        props.normalized,
        props.selection !== undefined,
        () => callbacks.current,
        () => navigationEnd.current?.(),
      ),
    [callbacks, props.loaded, props.normalized, props.selection !== undefined],
  );
  const comparisonEnvironment = useMemo(
    () =>
      viewerComparisonEnvironment(
        props.loaded,
        (error) => {
          report(error, "comparison");
        },
        props.scrollTogether,
        typeof props.index === "string" || props.index instanceof URL
          ? () => report(replacedDeployment, "catalogue")
          : undefined,
        typeof props.index === "string" || props.index instanceof URL,
        () => transport.current,
      ),
    [props.loaded, props.scrollTogether, report],
  );
  return (
    <ShellIdentifierProvider prefix={props.identifierPrefix}>
      <ShellStoreProvider
        comparisonEnvironment={comparisonEnvironment}
        context={{ embedded: true, theme: props.theme }}
        embeddedHost={environment}
        frameAdapter={props.adapter}
        frameBaseUrl={props.loaded.root}
        index={props.loaded.index}
        interactive={interactive}
        onVersionError={props.onVersionError}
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
