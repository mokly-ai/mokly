import {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";

import {
  MoklyViewer,
  postMessageAdapter,
  serveLiveSource,
} from "@mokly/viewer";
import type {
  MoklyLiveViewerProps,
  MoklyViewerHandle,
  ViewerError,
} from "@mokly/viewer";

import { viewerHostProps } from "../layout/drag-covers";

import { packageSlots } from "./bar";
import {
  catalogueArtifactOrigin,
  catalogueIndexUrl,
} from "./catalogue-source.web";
import type { ViewerHostProps, ViewerPresence } from "./host";
import { fromPackageSelection, toPackageSelection } from "./package-selection";
import { PlaceholderViewer } from "./placeholder";
import { CatalogueSourceContext } from "./source-context";

const noChanges = () => () => undefined;
const nobody: ReturnType<ViewerPresence["canvas"]> = {
  cursors: [],
  selections: [],
  readers: [],
};
const noOne = () => nobody;

/**
 * Mount the viewer with the source the stage has opened.
 *
 * A publication uses the host's index, detail reader and transport.
 * Live and local screens read from Serve. The frame adapter follows its
 * origin, and the stage receives the package's errors.
 * Presence supplies remote cursors and selections and receives local stage updates.
 */
export function ViewerHost(props: ViewerHostProps) {
  const {
    catalogue,
    selection,
    onSelectionChange,
    theme,
    status,
    slots,
    holdReady = false,
    presence,
    panel,
    viewerRef,
  } = props;
  const fallback = useRef({ status, stageMessage: props.stageMessage });
  const sources = useContext(CatalogueSourceContext);
  if (status !== "ready") {
    fallback.current = { status, stageMessage: props.stageMessage };
  }
  const source =
    catalogue?.kind === "publication" ? catalogue.source : undefined;
  const serve =
    catalogue?.kind === "live" || catalogue?.kind === "local"
      ? catalogue
      : undefined;
  const origin = serve?.origin ?? source?.origin;
  const root = useMemo(
    () => (origin === undefined ? undefined : catalogueArtifactOrigin(origin)),
    [origin],
  );
  const liveTransport = serve?.kind === "live" ? serve.transport : undefined;
  const usesServe = serve !== undefined;
  const liveSources = useMemo<
    Pick<MoklyLiveViewerProps, "index" | "live" | "transport"> | undefined
  >(
    () =>
      root && usesServe
        ? {
            index: catalogueIndexUrl(root),
            live: serveLiveSource({ origin: root.origin }),
            ...(liveTransport ? { transport: liveTransport } : {}),
          }
        : undefined,
    [root, usesServe, liveTransport],
  );
  const frameOrigin = root?.origin;
  const frameAdapter = useMemo(
    () =>
      frameOrigin === undefined
        ? undefined
        : postMessageAdapter({ frameOrigin }),
    [frameOrigin],
  );
  const packaged = useMemo(() => toPackageSelection(selection), [selection]);
  const composed = useMemo(() => packageSlots(slots), [slots]);
  const stage = presence?.stage;
  const handleRef = useMemo(() => {
    if (!stage) return viewerRef;
    if (!viewerRef) return stage;
    return (handle: MoklyViewerHandle | null) => {
      stage(handle);
      if (typeof viewerRef !== "function") {
        viewerRef.current = handle;
        return;
      }
      const cleanup = viewerRef(handle);
      if (typeof cleanup === "function")
        return () => {
          stage(null);
          cleanup();
        };
    };
  }, [stage, viewerRef]);
  const canvas = useSyncExternalStore(
    presence?.subscribe ?? noChanges,
    presence?.canvas ?? noOne,
    noOne,
  );
  const change = useCallback(
    (next: Parameters<typeof fromPackageSelection>[0]) => {
      onSelectionChange?.(fromPackageSelection(next));
    },
    [onSelectionChange],
  );
  const onServeError = serve?.onError;
  const error = useCallback(
    (reported: ViewerError) => {
      onServeError?.(reported);
      if (source === undefined) return;
      sources?.report(source, reported);
    },
    [onServeError, source, sources],
  );

  const sourceProps =
    root && catalogue?.kind === "publication"
      ? {
          index: catalogue.index,
          baseUrl: root,
          detail: catalogue.detail,
          transport: catalogue.transport,
        }
      : liveSources;
  if (status !== "ready" || !sourceProps || !frameAdapter) {
    return <PlaceholderViewer {...props} />;
  }
  if (holdReady) {
    return (
      <PlaceholderViewer
        {...props}
        status={fallback.current.status}
        stageMessage={fallback.current.stageMessage}
      />
    );
  }

  // The wrapper's mark lets the Mac window's drag check find what the package
  // draws, with no package selector.
  return (
    <div className="fo-published-viewer" {...viewerHostProps}>
      <MoklyViewer
        key={
          serve?.kind === "live"
            ? `${serve.origin}:${serve.mountKey}`
            : serve?.origin
        }
        {...sourceProps}
        frameAdapter={frameAdapter}
        theme={theme}
        selection={packaged}
        onSelectionChange={change}
        onError={error}
        slots={composed}
        ref={handleRef}
        remoteCursors={canvas.cursors}
        remoteSelections={canvas.selections}
        readers={canvas.readers}
        onStagePointer={presence?.stagePointer}
        onStageViewChange={presence?.stageViewChange}
        onStageSelectionChange={presence?.stageSelectionChange}
        onSearchKey={props.onSearchKey}
        {...(panel?.tab === undefined
          ? { onPanelTabChange: panel?.onChange }
          : { panelTab: panel.tab, onPanelTabChange: panel.onChange })}
      />
    </div>
  );
}
